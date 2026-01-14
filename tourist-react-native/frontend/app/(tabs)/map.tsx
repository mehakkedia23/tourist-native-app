import { StyleSheet } from 'react-native';
import { Text, View, Alert, Platform, ActivityIndicator } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import axios from 'axios';
import { useEffect, useState, useRef } from 'react';
import "../../global.css"
import MapView, { Circle, PROVIDER_GOOGLE, Region, Marker } from 'react-native-maps';

type GeofenceResult = {
    name: string;
    radius: number;
    lon: number;
    lat: number;
};

type GeofenceTaskData = {
    eventType: Location.GeofencingEventType;
    region: Location.LocationRegion;
};

const API_URL = 'https://quyen-pinier-unconcretely.ngrok-free.dev';
const GEOFENCE_TASK_NAME = 'GEOFENCE_TASK';

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true
    }),
});

const sendLocalNotification = (title: string, body: string) => {
    Notifications.scheduleNotificationAsync({
        content: {
            title: title,
            body: body,
            sound: 'default',
        },
        trigger: null,
    });
};

TaskManager.defineTask<GeofenceTaskData>(
    GEOFENCE_TASK_NAME,
    async ({ data, error }) => {
        if (error) {
            console.error('TaskManager Error:', error.message);
            return;
        }

        if (data) {
            const { eventType, region } = data;

            if (eventType === Location.GeofencingEventType.Enter) {
                console.log('Entered region:', region.identifier);
                sendLocalNotification(
                    '⚠️ DANGER ZONE ⚠️',
                    `You have entered ${region.identifier}`,
                );
            } else if (eventType === Location.GeofencingEventType.Exit) {
                console.log('Exited region:', region.identifier);
                sendLocalNotification(
                    '👍 Safe Zone',
                    `You have left ${region.identifier}`,
                );
            }
        }
    },
);
export default function MapScreen() {
    const [status, setStatus] = useState<string>('Initializing...');
    const [initialRegion, setInitialRegion] = useState<Region | null>(null);
    const [currentLocation, setCurrentLocation] = useState<{ lat: number, lon: number } | null>(null);
    const [nearbyFences, setNearbyFences] = useState<GeofenceResult[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const setupApp = async () => {
            console.log('=== APP SETUP STARTED ===');
            setStatus('Requesting permissions...');

            const permissionsGranted = await requestPermissions();
            if (!permissionsGranted) {
                setStatus('❌ Permissions denied');
                setIsLoading(false);
                return;
            }

            console.log('✅ Permissions granted');
            setStatus('Getting your location...');

            try {
                console.log('Attempting to get current location...');
                const location = await Location.getCurrentPositionAsync({
                    accuracy: Location.Accuracy.High,
                });

                console.log('✅ Got current location:', location.coords);

                const region = {
                    latitude: location.coords.latitude,
                    longitude: location.coords.longitude,
                    latitudeDelta: 0.01,
                    longitudeDelta: 0.01,
                };

                // Set both the region and current location
                setInitialRegion(region);
                setCurrentLocation({
                    lat: location.coords.latitude,
                    lon: location.coords.longitude
                });

                console.log('✅ Set initial region:', region);

                // Register geofences
                await registerGeofences(location);

                // Mark loading as complete
                setIsLoading(false);

                // Start watching for updates
                console.log('Starting location watch...');
                Location.watchPositionAsync(
                    {
                        accuracy: Location.Accuracy.High,
                        timeInterval: 5000,
                        distanceInterval: 10,
                    },
                    (newLocation) => {
                        console.log('📍 Location update:', newLocation.coords);
                        setCurrentLocation({
                            lat: newLocation.coords.latitude,
                            lon: newLocation.coords.longitude
                        });
                    }
                );

            } catch (error) {
                console.error('❌ Error getting location:', error);
                setStatus('❌ Could not get location');
                setIsLoading(false);
            }
        };

        setupApp();
    }, []);

    const requestPermissions = async (): Promise<boolean> => {
        try {
            const { status: foregroundStatus } = await Location.requestForegroundPermissionsAsync();
            if (foregroundStatus !== 'granted') return false;

            const { status: backgroundStatus } = await Location.requestBackgroundPermissionsAsync();
            if (backgroundStatus !== 'granted') return false;

            if (Device.isDevice) {
                const { status: notifStatus } = await Notifications.requestPermissionsAsync();
                if (notifStatus !== 'granted') return false;
            }

            if (Platform.OS === 'android') {
                await Notifications.setNotificationChannelAsync('default', {
                    name: 'default',
                    importance: Notifications.AndroidImportance.MAX,
                    vibrationPattern: [0, 250, 250, 250],
                    lightColor: '#FF231F7C',
                });
            }

            return true;
        } catch (error) {
            console.error('❌ Error requesting permissions:', error);
            return false;
        }
    };

    const registerGeofences = async (location: Location.LocationObject): Promise<void> => {
        setStatus('🔍 Finding nearby danger zones...');
        try {
            const { latitude, longitude } = location.coords;
            console.log(`Fetching geofences for lat: ${latitude}, lon: ${longitude}`);

            const response = await axios.get<GeofenceResult[]>(
                `${API_URL}/geofences-near-me`,
                {
                    params: { lat: latitude, lon: longitude },
                    timeout: 10000,
                },
            );

            const fences = response.data;
            console.log('✅ Received fences from server:', fences);

            setNearbyFences(fences);

            if (fences.length === 0) {
                setStatus('✅ No nearby danger zones. You are safe.');
                return;
            }

            const geofenceRegions: Location.LocationRegion[] = fences.map(
                (fence) => ({
                    identifier: fence.name,
                    latitude: fence.lat,
                    longitude: fence.lon,
                    radius: fence.radius,
                    notifyOnEnter: true,
                    notifyOnExit: true,
                }),
            );

            await Location.startGeofencingAsync(GEOFENCE_TASK_NAME, geofenceRegions);
            setStatus(`✅ Monitoring ${geofenceRegions.length} danger zone(s)`);

        } catch (error) {
            console.error('❌ Error fetching geofences:', error);
            setStatus('✅ Monitoring your location (server unavailable)');
        }
    };

    // Show loading screen
    if (isLoading) {
        return (
            <View className="flex-1 bg-gray-900 items-center justify-center">
                <ActivityIndicator size="large" color="#ffffff" />
                <Text className="text-white text-lg mt-4">{status}</Text>
            </View>
        );
    }

    // Show error screen if no location
    if (!initialRegion) {
        return (
            <View className="flex-1 bg-gray-900 items-center justify-center p-5">
                <Text className="text-red-500 text-xl mb-4">❌ Location Error</Text>
                <Text className="text-white text-center">{status}</Text>
            </View>
        );
    }
    return (
        <View style={styles.container}>
            <MapView
                style={styles.map}
                provider={PROVIDER_GOOGLE}
                showsUserLocation={true}
                initialRegion={initialRegion}
                followsUserLocation={true}
                showsMyLocationButton={true}
                showsCompass={true}
            >
                {/* Show current location as a marker if available */}
                {currentLocation && (
                    <Marker
                        coordinate={{
                            latitude: currentLocation.lat,
                            longitude: currentLocation.lon
                        }}
                        title="You are here"
                        description="Current Location"
                    />
                )}

                {/* Draw danger zone circles */}
                {nearbyFences.map((fence, index) => (
                    <Circle
                        key={`${fence.name}-${index}`}
                        center={{ latitude: fence.lat, longitude: fence.lon }}
                        radius={fence.radius}
                        strokeColor="rgba(255, 0, 0, 0.8)"
                        fillColor="rgba(255, 0, 0, 0.2)"
                        strokeWidth={3}
                    />
                ))}
            </MapView>
            {/* Status bar at bottom */}
            <View className="absolute bottom-0 left-0 right-0 p-5 bg-gray-900/95 border-t border-gray-700">
                <Text className="text-2xl font-bold text-white text-center mb-2">
                    Geofence Prototype
                </Text>
                <Text className="text-base text-gray-300 text-center">
                    {status}
                </Text>
                {currentLocation && (
                    <Text className="text-xs text-gray-500 text-center mt-2">
                        📍 {currentLocation.lat.toFixed(4)}, {currentLocation.lon.toFixed(4)}
                    </Text>
                )}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    map: {
        width: '100%',
        height: '100%',
    },
});
