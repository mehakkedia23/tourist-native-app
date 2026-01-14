import React, { useState } from "react";
import {
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    TextInput,
    ScrollView
} from "react-native";
import * as Location from "expo-location";

// 1. Define the shape of a Contact object
interface Contact {
    id: string;
    phoneNumber: string;
}

export default function App() {
    const [loading, setLoading] = useState(false);
    const [phoneInput, setPhoneInput] = useState("");

    // 2. Fix: Tell useState that this is an array of 'Contact' objects
    const [contacts, setContacts] = useState<Contact[]>([]);

    const getCurrentLocation = async () => {
        let { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
            Alert.alert("Permission denied", "Allow location access to use SOS.");
            return null;
        }
        const location = await Location.getCurrentPositionAsync({});
        return location.coords;
    };

    const addContact = () => {
        if (!phoneInput.includes("+") || phoneInput.length < 10) {
            Alert.alert("Invalid Number", "Please enter with Country Code (e.g., +919876543210)");
            return;
        }

        const newContact: Contact = {
            id: Date.now().toString(),
            phoneNumber: phoneInput.trim()
        };

        setContacts([...contacts, newContact]);
        setPhoneInput("");
    };

    const sendSOS = async () => {
        if (contacts.length === 0) return Alert.alert("No Contacts", "Add a phone number first.");
        setLoading(true);

        try {
            const coords = await getCurrentLocation();
            if (!coords) {
                setLoading(false);
                return;
            }

            const res = await fetch("https://quyen-pinier-unconcretely.ngrok-free.dev/send-sos", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    userId: "User-Demo",
                    location: { lat: coords.latitude, lng: coords.longitude },
                    contacts: contacts
                }),
            });

            const data = await res.json();
            if (!data.success) throw new Error(data.message || "Failed");

            Alert.alert("Success", "WhatsApp SOS sent successfully!");

        } catch (err: any) {
            // 3. Fix: explicitly type err as 'any' to access .message safely
            Alert.alert("Error", err.message || "Something went wrong");
        } finally {
            setLoading(false);
        }
    };

    return (
        <View className="flex-1 bg-white pt-12 px-6">
            <Text className="text-2xl font-bold mb-6 text-center text-green-600">WhatsApp SOS Demo</Text>

            <View className="mb-6">
                <Text className="text-gray-700 font-semibold mb-2">Add Emergency Phone Number</Text>
                <TextInput
                    className="border border-gray-300 rounded-lg p-3 bg-gray-50 mb-2"
                    placeholder="+919876543210"
                    keyboardType="phone-pad"
                    value={phoneInput}
                    onChangeText={setPhoneInput}
                />
                <TouchableOpacity onPress={addContact} className="bg-green-600 p-3 rounded-lg items-center">
                    <Text className="text-white font-bold">Add Contact</Text>
                </TouchableOpacity>

                {/* 4. Fix: Removed angle brackets around 'keyword' to prevent JSX error */}
                <Text className="text-xs text-gray-500 mt-2">
                    *Note: For Twilio Sandbox, this number must first send "join your-keyword" to the bot.
                </Text>
            </View>

            <ScrollView className="flex-1 mb-4">
                {contacts.map((c) => (
                    <View key={c.id} className="p-3 border-b border-gray-100 flex-row justify-between">
                        <Text>{c.phoneNumber}</Text>
                        <TouchableOpacity onPress={() => setContacts(contacts.filter(x => x.id !== c.id))}>
                            <Text className="text-red-500">Remove</Text>
                        </TouchableOpacity>
                    </View>
                ))}
            </ScrollView>

            <TouchableOpacity onPress={sendSOS} disabled={loading} className="bg-red-600 p-5 rounded-xl mb-8">
                {loading ? <ActivityIndicator color="#fff" /> : <Text className="text-white text-center font-bold text-lg">SEND SOS ALERT</Text>}
            </TouchableOpacity>
        </View>
    );
}
