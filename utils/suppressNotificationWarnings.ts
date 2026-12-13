// Suppress expo-notifications warning in Expo Go
// This won't eliminate it completely, but reduces console noise
const originalWarn = console.warn;
const originalError = console.error;

console.warn = (...args) => {
    const message = args[0];
    if (
        typeof message === 'string' &&
        (message.includes('expo-notifications') ||
            message.includes('Push notifications') ||
            message.includes('Expo Go'))
    ) {
        // Skip logging notification warnings
        return;
    }
    originalWarn(...args);
};

console.error = (...args) => {
    const message = args[0];
    if (
        typeof message === 'string' &&
        (message.includes('expo-notifications') ||
            message.includes('Push notifications') ||
            message.includes('DevicePushTokenAutoRegistration'))
    ) {
        // Skip logging notification errors
        return;
    }
    originalError(...args);
};

export { };

