import express, { Request, Response } from "express";
import cors from "cors";
import { PrismaClient } from "../prisma/generated/prisma";
import axios, { AxiosError } from "axios";
import twilio from "twilio";
import multer from "multer";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { VLMAnalyzer, GeoContext } from "./vlmService";

dotenv.config();

const prisma = new PrismaClient();
const app = express();
const port = 3001;

app.use(cors());
app.use(express.json());

// Log every incoming request
app.use((req, res, next) => {
    console.log(`📡 Incoming ${req.method} request to: ${req.url}`);
    next();
});


const TELEGRAM_API = `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}`;

export const sendTelegramAlert = async (chatId: string, text: string) => {
    try {
        await axios.post(`${TELEGRAM_API}/sendMessage`, {
            chat_id: chatId,
            text,
            parse_mode: "HTML"
        });
    } catch (err) {
        if (err instanceof Error) {
            console.error(err.message);
        } else {
            console.error("Unknown error:", err);
        }
    }
};

type GeofenceRes = {
    name: string,
    radius: number,
    lon: number,
    lat: number
}

app.get('/geofences-near-me', async (req: Request, res: Response) => {
    console.log("req reaching here")
    const { lat, lon } = req.query as { lat?: string; lon?: string };
    const searchRadiusMeters = 20000;

    if (!lat || !lon) {
        return res.status(400).json({
            error: "lat and lon are required"
        })
    }
    const latNum = parseFloat(lat);
    const lonNum = parseFloat(lon);
    if (isNaN(latNum) || isNaN(lonNum)) {
        return res.status(400).json({
            error: "lat and lon must be a number"
        })
    }

    try {

        const results = await prisma.$queryRaw<GeofenceRes[]>`
      SELECT 
        name, 
        radius_meters AS "radius",
        ST_X(geom::geometry) as lon, 
        ST_Y(geom::geometry) as lat
      FROM 
        geofences
      WHERE 
        ST_DWithin(
          geom,
          ST_MakePoint(${lonNum}, ${latNum})::geography,
          ${searchRadiusMeters}
        );
    `;
        res.json(results);

    } catch (error) {
        console.error("DB error", error);
        res.status(500).json({
            error: "server error"
        })
    }
})


const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// Load Geo DB
let GEO_CONTEXTS: Record<string, GeoContext> = {};
try {
    const data = fs.readFileSync(path.join(__dirname, "geo_context_db.json"), "utf-8");
    GEO_CONTEXTS = JSON.parse(data);
    console.log(`✅ Loaded ${Object.keys(GEO_CONTEXTS).length} locations from database.`);
} catch (error) {
    console.warn("⚠️ geo_context_db.json not found. Geo-fencing will fail.");
}

// Initialize VLM
const VLM_PROVIDER = (process.env.VLM_PROVIDER as "gemini" | "openai" | "anthropic") || "gemini";
let vlmAnalyzer: VLMAnalyzer;

try {
    vlmAnalyzer = new VLMAnalyzer(VLM_PROVIDER);
    console.log(`✅ VLM Initialized with provider: ${VLM_PROVIDER}`);
} catch (error) {
    console.error("❌ VLM Initialization Failed:", error);
}


/**
 * Haversine formula to find nearest context
 */
function findNearestGeoContext(lat: number, lon: number): GeoContext | null {
    const R = 6371; // Earth radius in km
    let nearest: GeoContext | null = null;
    let minDist = Infinity;

    const toRad = (val: number) => (val * Math.PI) / 180;

    for (const key in GEO_CONTEXTS) {
        const ctx = GEO_CONTEXTS[key];
        if (!ctx) continue;
        const dLat = toRad(ctx.lat - lat);
        const dLon = toRad(ctx.lon - lon);
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat)) *
            Math.cos(toRad(ctx.lat)) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        const distanceKm = R * c;

        if (distanceKm <= ctx.radius_km) {
            if (distanceKm < minDist) {
                minDist = distanceKm;
                nearest = ctx;
            }
        }
    }
    return nearest;
}

/**
 * Robust JSON extraction
 */
function parseRobustJSON(rawText: string): any {
    // 1. Remove Markdown code blocks (```json ... ```)
    let cleanText = rawText.replace(/```json/g, "").replace(/```/g, "");

    // 2. Find the first '{' and last '}' to isolate the object
    const firstBrace = cleanText.indexOf('{');
    const lastBrace = cleanText.lastIndexOf('}');

    if (firstBrace !== -1 && lastBrace !== -1) {
        cleanText = cleanText.substring(firstBrace, lastBrace + 1);
    }

    // 3. Simple cleanup for common LLM JSON errors
    // Remove trailing commas before closing braces/brackets (e.g., "item", } -> "item" })
    cleanText = cleanText.replace(/,(\s*[}\]])/g, '$1');

    try {
        return JSON.parse(cleanText);
    } catch (e) {
        console.error("❌ JSON Parse Failed on:", cleanText);

        // Fallback: Return a valid object so the app doesn't show "Error"
        return {
            safety_level: "caution",
            priority_alerts: [],
            translations: {},
            cultural_notes: [],
            scam_warnings: [],
            general_info: cleanText // Return the raw text so you can at least read it
        };
    }
}

app.get("/health", (req, res) => {
    res.json({
        status: "running",
        provider: VLM_PROVIDER,
        locations_loaded: Object.keys(GEO_CONTEXTS).length
    });
});

app.post("/analyze", upload.single("image"), async (req: Request, res: Response) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: "No image file provided" });
        }

        const { latitude, longitude, demo_mode } = req.body;

        // 1. DEMO MODE
        if (demo_mode === "true" || demo_mode === true) {
            return res.json({
                safety_level: "caution",
                priority_alerts: ["Unauthorized photographers detected", "High crowd density"],
                translations: { Sign: "Entry Prohibited" },
                cultural_notes: ["Remove shoes before entering", "Cover shoulders"],
                scam_warnings: ["Guides claiming ticket counter is closed"],
                general_info: "[DEMO MODE] Analysis of Taj Mahal entrance.",
                geo_context: GEO_CONTEXTS["taj_mahal"],
                timestamp: new Date().toISOString()
            });
        }

        // 2. Geo Context
        let geoData: GeoContext | undefined;
        if (latitude && longitude) {
            geoData = findNearestGeoContext(parseFloat(latitude), parseFloat(longitude)) || undefined;
            if (geoData) {
                console.log(`📍 User located at: ${geoData.name}`);
            }
        }

        // 3. Analyze
        if (!vlmAnalyzer) {
            return res.status(503).json({ error: "AI Service not initialized" });
        }

        const result = await vlmAnalyzer.analyze(req.file.buffer, geoData);

        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        // 4. Parse & Return
        const parsedData = parseRobustJSON(result.raw_response);

        res.json({
            safety_level: parsedData.safety_level || "unknown",
            priority_alerts: parsedData.priority_alerts || [],
            translations: parsedData.translations || {},
            cultural_notes: parsedData.cultural_notes || [],
            scam_warnings: parsedData.scam_warnings || [],
            general_info: parsedData.general_info || "",
            geo_context: geoData || null,
            timestamp: new Date().toISOString()
        });

    } catch (error: any) {
        console.error("Server Error:", error);
        res.status(500).json({ error: error.message });
    }
});
// Config Twilio
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const client = twilio(accountSid, authToken);

// The "From" number is your Twilio Sandbox Number (e.g., whatsapp:+14155238886)
const TWILIO_WHATSAPP_NUMBER = "whatsapp:+14155238886";

app.post("/send-sos", async (req, res) => {
    const { userId, location, contacts } = req.body;

    if (!contacts || contacts.length === 0) {
        return res.status(400).json({ success: false, message: "No contacts" });
    }

    // 2. Construct Google Maps Link
    const locationUrl = `https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}`;

    const sosMessage = `
🚨 *SOS ALERT* 🚨
User *${userId}* needs help!

📍 *Location:*
${locationUrl}
`;

    try {
        // 3. Batch Send (Loop through contacts)
        const sendPromises = contacts.map((c: any) => {
            // Ensure phone number has country code (e.g., +91 for India)
            // Twilio requires 'whatsapp:' prefix for the ID
            const toParams = {
                from: TWILIO_WHATSAPP_NUMBER,
                to: `whatsapp:${c.phoneNumber}`, // ID from frontend must be like '+919876543210'
                body: sosMessage,
            };

            return client.messages.create(toParams);
        });

        await Promise.all(sendPromises);

        console.log(`SOS Sent to ${contacts.length} contacts via WhatsApp`);
        res.json({ success: true, message: "SOS alerts sent" });

    } catch (err: any) {
        console.error("Twilio Error:", err.message);
        res.status(500).json({ success: false, error: err.message });
    }
});
app.listen(port, "0.0.0.0", () => {
    console.log(`Backend is running on port ${port}`)
})
