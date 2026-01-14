import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, ScrollView, Alert, Platform, Modal, Image } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import axios from 'axios';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';

// --- CONFIGURATION ---
const API_URL = "https://quyen-pinier-unconcretely.ngrok-free.dev/analyze";

// --- TYPES ---
interface SafetyResponse {
    safety_level: 'safe' | 'caution' | 'danger' | 'unknown';
    priority_alerts: string[];
    translations: Record<string, string>;
    cultural_notes: string[];
    scam_warnings: string[];
    general_info: string;
    geo_context?: {
        name: string;
    };
}

// --- COMPONENTS ---

const StatusBadge = ({ level }: { level: string }) => {
    let color = "bg-gray-500";
    let icon = "help-circle";
    if (level === 'safe') { color = "bg-green-600"; icon = "checkmark-circle"; }
    if (level === 'caution') { color = "bg-yellow-600"; icon = "warning"; }
    if (level === 'danger') { color = "bg-red-600"; icon = "alert-circle"; }

    return (
        <View className={`flex-row items-center px-4 py-2 rounded-full ${color} self-start mb-4 shadow-sm`}>
            <Ionicons name={icon as any} size={20} color="white" />
            <Text className="text-white font-bold uppercase ml-2 tracking-wider">{level}</Text>
        </View>
    );
};

const ResultModal = ({ visible, data, onClose }: { visible: boolean; data: SafetyResponse | null; onClose: () => void }) => {
    if (!data) return null;

    return (
        <Modal visible={visible} animationType="slide" transparent={true}>
            <View className="flex-1 bg-black/50 justify-end">
                <View className="bg-white h-[85%] rounded-t-3xl p-6 shadow-2xl">
                    {/* Handle Bar */}
                    <View className="self-center w-16 h-1.5 bg-gray-300 rounded-full mb-6" />

                    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
                        {/* Header */}
                        <View className="flex-row justify-between items-start mb-4">
                            <View>
                                <Text className="text-gray-500 text-xs font-bold mb-1 uppercase tracking-widest">Analysis Result</Text>
                                <StatusBadge level={data.safety_level} />
                            </View>
                            <TouchableOpacity onPress={onClose} className="bg-gray-100 p-2 rounded-full">
                                <Ionicons name="close" size={24} color="#333" />
                            </TouchableOpacity>
                        </View>

                        {/* Location Context */}
                        {data.geo_context && (
                            <View className="flex-row items-center mb-6 bg-blue-50 p-3 rounded-xl border border-blue-100">
                                <Ionicons name="location" size={20} color="#2563EB" />
                                <Text className="ml-2 text-blue-800 font-semibold">{data.geo_context.name}</Text>
                            </View>
                        )}

                        {/* General Info */}
                        <Text className="text-gray-700 leading-6 mb-6 text-base">{data.general_info}</Text>

                        {/* Priority Alerts */}
                        {data.priority_alerts.length > 0 && (
                            <View className="mb-6">
                                <Text className="text-red-600 font-bold mb-3 flex-row items-center text-lg">
                                    <Ionicons name="megaphone" size={18} /> CRITICAL ALERTS
                                </Text>
                                {data.priority_alerts.map((alert, idx) => (
                                    <View key={idx} className="flex-row mb-2 bg-red-50 p-3 rounded-lg border border-red-100">
                                        <Ionicons name="alert-circle" size={18} color="#DC2626" style={{ marginTop: 2 }} />
                                        <Text className="ml-2 text-red-800 flex-1 font-medium">{alert}</Text>
                                    </View>
                                ))}
                            </View>
                        )}

                        {/* Translations */}
                        {Object.keys(data.translations).length > 0 && (
                            <View className="mb-6">
                                <Text className="text-indigo-600 font-bold mb-3 text-lg">
                                    <Ionicons name="language" size={18} /> TRANSLATIONS
                                </Text>
                                <View className="bg-indigo-50 rounded-xl p-4">
                                    {Object.entries(data.translations).map(([key, value], idx) => (
                                        <View key={idx} className="flex-row justify-between py-2 border-b border-indigo-100 last:border-0">
                                            <Text className="text-gray-600 font-medium w-1/2 pr-2">{key}</Text>
                                            <View className="w-px bg-indigo-200 h-full mx-2" />
                                            <Text className="text-indigo-900 font-bold w-1/2">{value}</Text>
                                        </View>
                                    ))}
                                </View>
                            </View>
                        )}

                        {/* Scams */}
                        {data.scam_warnings.length > 0 && (
                            <View className="mb-6">
                                <Text className="text-orange-600 font-bold mb-3 text-lg">
                                    <Ionicons name="skull" size={18} /> SCAM WARNINGS
                                </Text>
                                {data.scam_warnings.map((scam, idx) => (
                                    <View key={idx} className="flex-row items-center mb-2">
                                        <View className="w-1.5 h-1.5 bg-orange-500 rounded-full mr-2" />
                                        <Text className="text-gray-700">{scam}</Text>
                                    </View>
                                ))}
                            </View>
                        )}

                        {/* Cultural Notes */}
                        {data.cultural_notes.length > 0 && (
                            <View className="mb-8">
                                <Text className="text-emerald-600 font-bold mb-3 text-lg">
                                    <Ionicons name="flower" size={18} /> CULTURAL TIPS
                                </Text>
                                {data.cultural_notes.map((note, idx) => (
                                    <View key={idx} className="flex-row items-center mb-2">
                                        <Ionicons name="information-circle-outline" size={18} color="#059669" className="mr-2" />
                                        <Text className="text-gray-700 ml-2">{note}</Text>
                                    </View>
                                ))}
                            </View>
                        )}

                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
};

export default function HomeScreen() {
    const [permission, requestPermission] = useCameraPermissions();
    const [location, setLocation] = useState<Location.LocationObject | null>(null);
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<SafetyResponse | null>(null);
    const [modalVisible, setModalVisible] = useState(false);
    const [facing, setFacing] = useState<'back' | 'front'>('back');

    const cameraRef = useRef<CameraView>(null);

    // 1. Init Permissions
    useEffect(() => {
        (async () => {
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert('Permission needed', 'Location is required for safety context.');
                return;
            }
            const loc = await Location.getCurrentPositionAsync({});
            setLocation(loc);
        })();
    }, []);

    if (!permission) return <View />;
    if (!permission.granted) {
        return (
            <View className="flex-1 justify-center items-center bg-gray-900 p-6">
                <Text className="text-white text-center mb-6 text-lg">We need camera access to analyze your surroundings.</Text>
                <TouchableOpacity onPress={requestPermission} className="bg-blue-600 px-6 py-3 rounded-lg">
                    <Text className="text-white font-bold">Grant Permission</Text>
                </TouchableOpacity>
            </View>
        );
    }

    // 2. Capture & Analyze
    const takePicture = async () => {
        if (!cameraRef.current) return;

        setLoading(true);
        try {
            const photo = await cameraRef.current.takePictureAsync({
                quality: 0.5,
                base64: false,
            });

            if (!photo) throw new Error("Failed to capture image");

            const formData = new FormData();
            // @ts-ignore: React Native FormData signature is slightly different
            formData.append('image', {
                uri: photo.uri,
                type: 'image/jpeg',
                name: 'upload.jpg',
            });

            if (location) {
                formData.append('latitude', String(location.coords.latitude));
                formData.append('longitude', String(location.coords.longitude));
            }

            //Remove manual Content-Type header
            const response = await axios.post<SafetyResponse>(API_URL, formData, {
                headers: {
                    'Accept': 'application/json',
                }
            });

            setResult(response.data);
            setModalVisible(true);

        } catch (error: any) {
            console.error(error); // Log the real error to console
            Alert.alert("Analysis Failed", error.message || "Check server console");
        } finally {
            setLoading(false);
        }
    };

    const pickImage = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.5,
        });

        if (!result.canceled && result.assets[0]) {
            // Reuse logic (could refactor into single function)
            // For brevity, just calling API logic here again would be ideal
            setLoading(true);
            try {
                const formData = new FormData();
                formData.append('image', {
                    uri: result.assets[0].uri,
                    type: 'image/jpeg',
                    name: 'upload.jpg',
                } as any);
                if (location) {
                    formData.append('latitude', location.coords.latitude.toString());
                    formData.append('longitude', location.coords.longitude.toString());
                }
                const response = await axios.post<SafetyResponse>(API_URL, formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                setResult(response.data);
                setModalVisible(true);
            } catch (e) {
                Alert.alert("Error", "Upload failed");
            } finally {
                setLoading(false);
            }
        }
    };

    return (
        <SafeAreaView className="flex-1 bg-black">
            {/* Top Bar */}
            <View className="absolute top-12 left-0 right-0 z-10 flex-row justify-between px-6">
                <TouchableOpacity className="bg-black/40 p-2 rounded-full backdrop-blur-md">
                    <Ionicons name="settings-outline" size={24} color="white" />
                </TouchableOpacity>
                <View className="bg-black/40 px-4 py-2 rounded-full flex-row items-center">
                    <Ionicons name="shield-checkmark" size={16} color="#4ADE80" />
                    <Text className="text-white font-bold ml-2 text-xs">AI GUARD ACTIVE</Text>
                </View>
                <TouchableOpacity onPress={() => setFacing(f => f === 'back' ? 'front' : 'back')} className="bg-black/40 p-2 rounded-full">
                    <Ionicons name="camera-reverse-outline" size={24} color="white" />
                </TouchableOpacity>
            </View>

            {/* Camera View */}
            <CameraView
                ref={cameraRef}
                style={{ flex: 1 }}
                facing={facing}
            >
                {/* Loading Overlay */}
                {loading && (
                    <View className="absolute inset-0 bg-black/60 justify-center items-center">
                        <ActivityIndicator size="large" color="#4ADE80" />
                        <Text className="text-white mt-4 font-bold tracking-widest">ANALYZING SCENE...</Text>
                        <Text className="text-gray-300 text-xs mt-2">Checking scams & translating signs</Text>
                    </View>
                )}
            </CameraView>

            {/* Bottom Controls */}
            <View className="bg-black/80 pb-8 pt-6 px-6 rounded-t-3xl absolute bottom-0 left-0 right-0 flex-row justify-between items-center">

                {/* Gallery Button */}
                <TouchableOpacity onPress={pickImage} className="w-12 h-12 rounded-full bg-gray-800 justify-center items-center">
                    <Ionicons name="images" size={24} color="white" />
                </TouchableOpacity>

                {/* Shutter Button */}
                <TouchableOpacity
                    onPress={takePicture}
                    disabled={loading}
                    className="w-20 h-20 rounded-full border-4 border-white justify-center items-center"
                >
                    <View className="w-16 h-16 bg-white rounded-full" />
                </TouchableOpacity>

                {/* Recent/History Button (Placeholder) */}
                <TouchableOpacity className="w-12 h-12 rounded-full bg-gray-800 justify-center items-center">
                    <MaterialIcons name="history" size={24} color="white" />
                </TouchableOpacity>

            </View>

            {/* Results Modal */}
            <ResultModal
                visible={modalVisible}
                data={result}
                onClose={() => setModalVisible(false)}
            />
        </SafeAreaView>
    );
}
