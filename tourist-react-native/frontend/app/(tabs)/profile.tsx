import { Text, View, Image, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import QRCode from 'react-native-qrcode-svg';

// --- 1. MOCK DATA ---
const MOCK_USER = {
    name: "Swapnil",
    email: "swapnil@demo-email.com",
    address: "123 Main St, Raipur, CG",
    bloodType: "O+",
    emergencyContact: "Mr. Kumar (Father) - 9876543210",
    uuid: "a1b2c3d4-e5f6-7890-abcd-123456789ef0"
};

// --- 2. INFO CARD COMPONENT ---
const InfoCard = ({ icon, label, value }: { icon: string, label: string, value: string }) => (
    <View className="bg-gray-800/50 rounded-2xl p-4 mb-3 border border-gray-700/50">
        <Text className="text-gray-400 text-xs font-medium mb-1 uppercase tracking-wide">
            {label}
        </Text>
        <Text className="text-white text-base font-semibold">
            {value}
        </Text>
    </View>
);

// --- 3. THE COMPONENT ---
export default function ProfileScreen() {
    return (
        <SafeAreaView className="flex-1 bg-gray-950">
            <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
                {/* Header Section with Gradient */}
                <View className="px-6 pt-6 pb-8 bg-gradient-to-b from-blue-900/20 to-transparent">
                    {/* Profile Avatar */}
                    <View className="items-center mb-6">
                        <View className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 items-center justify-center shadow-lg shadow-blue-500/50">
                            <Text className="text-white text-4xl font-bold">
                                {MOCK_USER.name.charAt(0)}
                            </Text>
                        </View>
                    </View>

                    {/* User's Name */}
                    <Text className="text-4xl font-bold text-white text-center mb-2">
                        {MOCK_USER.name}
                    </Text>
                    <View className="bg-blue-500/20 self-center px-4 py-1.5 rounded-full border border-blue-500/30">
                        <Text className="text-blue-400 text-sm font-semibold">
                            Verified Member
                        </Text>
                    </View>
                </View>

                {/* User Details Section */}
                <View className="px-6 mb-6">
                    <Text className="text-white text-xl font-bold mb-4">
                        Personal Information
                    </Text>

                    <InfoCard
                        icon="📧"
                        label="Email Address"
                        value={MOCK_USER.email}
                    />
                    <InfoCard
                        icon="📍"
                        label="Address"
                        value={MOCK_USER.address}
                    />
                    <InfoCard
                        icon="🩸"
                        label="Blood Type"
                        value={MOCK_USER.bloodType}
                    />
                    <InfoCard
                        icon="🚨"
                        label="Emergency Contact"
                        value={MOCK_USER.emergencyContact}
                    />
                </View>

                {/* QR Code Section */}
                <View className="px-6 pb-8">
                    <Text className="text-white text-xl font-bold mb-4">
                        Verification QR Code
                    </Text>

                    {/* QR Code Container with Modern Design */}
                    <View className="bg-gray-800/50 rounded-3xl p-6 border border-gray-700/50 items-center">
                        {/* QR Code with Glow Effect */}
                        <View className="bg-white rounded-2xl p-6 shadow-2xl shadow-blue-500/20">
                            <Image
                                source={require('../../assets/frame.png')}
                                className="w-56 h-56"
                                resizeMode="contain"
                            />
                        </View>

                        {/* UUID Display */}
                        <View className="mt-6 bg-gray-900/70 rounded-xl px-4 py-3 border border-gray-700/30">
                            <Text className="text-gray-400 text-xs font-medium text-center mb-1">
                                SECURE ID
                            </Text>
                            <Text className="text-blue-400 text-xs font-mono text-center">
                                {MOCK_USER.uuid}
                            </Text>
                        </View>

                        {/* Instructions */}
                        <Text className="text-gray-400 mt-6 text-center text-sm leading-6 px-4">
                            Present this QR code to authorized personnel for secure verification
                        </Text>
                    </View>

                    {/* Security Notice */}
                    <View className="mt-6 bg-blue-900/20 rounded-2xl p-5 border border-blue-500/20">
                        <View className="flex-row items-center mb-2">
                            <View className="w-2 h-2 rounded-full bg-blue-500 mr-2" />
                            <Text className="text-blue-400 font-semibold text-base">
                                Privacy Protected
                            </Text>
                        </View>
                        <Text className="text-gray-300 text-sm leading-6">
                            This QR code contains only your secure ID. Your personal information
                            is stored safely and accessed only by authorized personnel.
                        </Text>
                    </View>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}
