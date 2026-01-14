import { GoogleGenerativeAI } from "@google/generative-ai";
import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import dotenv from "dotenv";

dotenv.config();

export type VLMProvider = "gemini" | "openai" | "anthropic";

export interface GeoContext {
    name: string;
    lat: number;
    lon: number;
    radius_km: number;
    common_scams?: string[];
    safety_rules?: string[];
    cultural_notes?: string[];
}

export class VLMAnalyzer {
    private provider: VLMProvider;
    private geminiModel: any;
    private openaiClient: OpenAI | null = null;
    private anthropicClient: Anthropic | null = null;

    constructor(provider: VLMProvider = "gemini") {
        this.provider = provider;

        if (provider === "gemini") {
            const apiKey = process.env.GEMINI_API_KEY;
            if (!apiKey) throw new Error("GEMINI_API_KEY not found");
            const genAI = new GoogleGenerativeAI(apiKey);
            this.geminiModel = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
        } else if (provider === "openai") {
            this.openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
        } else if (provider === "anthropic") {
            this.anthropicClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
        }
    }

    /**
     * Compresses image buffer to JPEG < 500KB using Sharp
     */
    async preprocessImage(buffer: Buffer): Promise<Buffer> {
        try {
            // Resize to max 1024x1024 and compress
            return await sharp(buffer)
                .resize(1024, 1024, { fit: "inside" })
                .jpeg({ quality: 80, mozjpeg: true })
                .toBuffer();
        } catch (error) {
            console.error("Image processing failed:", error);
            throw error;
        }
    }

    createSystemPrompt(geoContext?: GeoContext): string {
        let basePrompt = `You are a safety and cultural assistant for tourists in India.
Analyze the image provided.

OUTPUT FORMAT:
You must output ONLY a valid JSON object. Do not add Markdown formatting or text before/after.
Structure:
{
  "safety_level": "safe|caution|danger|unknown",
  "priority_alerts": ["List of urgent warnings"],
  "translations": {"original_text": "translated_text"},
  "cultural_notes": ["Relevant customs or dress codes"],
  "scam_warnings": ["Potential scams visible or relevant to location"],
  "general_info": "Brief summary of the scene"
}

ANALYSIS RULES:
1. **SAFETY:** Look for crowds, structural damage, or wildlife. If image is blurry, set safety_level to "unknown".
2. **SIGNS:** Translate any visible text to English.
3. **CONTEXT:** If I provide location context below, use it to identify specific scams.
4. **DISCLAIMER:** Always include "AI analysis may be imperfect." in general_info.
`;

        if (geoContext) {
            let locationInfo = `\n\n[LOCATION CONTEXT]\nUser is at: ${geoContext.name}\n`;
            if (geoContext.common_scams) locationInfo += `KNOWN SCAMS HERE: ${geoContext.common_scams.join(", ")}\n`;
            if (geoContext.safety_rules) locationInfo += `SAFETY RULES HERE: ${geoContext.safety_rules.join(", ")}\n`;
            if (geoContext.cultural_notes) locationInfo += `CULTURE: ${geoContext.cultural_notes.join(", ")}\n`;

            basePrompt += locationInfo;
            basePrompt += "\nINSTRUCTION: Check if the image shows any of the 'KNOWN SCAMS' or violations of 'SAFETY RULES' listed above.";
        }

        return basePrompt;
    }

    async analyze(imageBuffer: Buffer, geoContext?: GeoContext): Promise<any> {
        const processedBuffer = await this.preprocessImage(imageBuffer);
        const prompt = this.createSystemPrompt(geoContext);

        try {
            if (this.provider === "gemini") {
                const result = await this.geminiModel.generateContent({
                    contents: [
                        {
                            role: "user",
                            parts: [
                                { text: prompt },
                                { inlineData: { mimeType: "image/jpeg", data: processedBuffer.toString("base64") } }
                            ]
                        }
                    ],
                    generationConfig: {
                        responseMimeType: "application/json",
                    },
                });
                return { success: true, raw_response: result.response.text(), provider: "gemini" };
            }
            else if (this.provider === "openai" && this.openaiClient) {
                const response = await this.openaiClient.chat.completions.create({
                    model: "gpt-4o",
                    messages: [
                        { role: "system", content: "You are a helpful safety assistant. Output JSON only." },
                        {
                            role: "user",
                            content: [
                                { type: "text", text: prompt },
                                { type: "image_url", image_url: { url: `data:image/jpeg;base64,${processedBuffer.toString("base64")}` } }
                            ],
                        },
                    ],
                    response_format: { type: "json_object" },
                    max_tokens: 800,
                });
                return { success: true, raw_response: response.choices[0]?.message.content, provider: "openai" };
            }

            else if (this.provider === "anthropic" && this.anthropicClient) {
                const response = await this.anthropicClient.messages.create({
                    model: "claude-3-5-sonnet-20241022",
                    max_tokens: 1024,
                    messages: [
                        {
                            role: "user",
                            content: [
                                { type: "image", source: { type: "base64", media_type: "image/jpeg", data: processedBuffer.toString("base64") } },
                                { type: "text", text: prompt }
                            ]
                        }
                    ]
                });
                // Accessing content safely (Anthropic types can be tricky)
                const textContent = response.content.find(c => c.type === 'text');
                return { success: true, raw_response: textContent ? textContent.text : "", provider: "anthropic" };
            }
        } catch (error: any) {
            console.error("VLM Error:", error);
            return { success: false, error: error.message };
        }
    }
}
