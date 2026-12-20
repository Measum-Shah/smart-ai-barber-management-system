import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { TouchableOpacity, Text } from 'react-native';
import {
  Home,
  User,
  LogOut,
  BarChart3,
  Calendar,
  Users,
  Banknote,
  Scissors,
  Camera,
} from 'lucide-react-native';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import AuthScreen from './src/screens/AuthScreen';
import HomeScreen from './src/screens/HomeScreen';
import BookScreen from './src/screens/BookScreen';
import AIStudioScreen from './src/screens/AIStudioScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import AdminScreen from './src/screens/AdminScreen';
import { COLORS } from './src/theme/colors';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function HomeStackNavigator({ headerRight }) {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.obsidian },
        headerTintColor: '#FFFFFF',
        headerRight,
      }}
    >
      <Stack.Screen
        name="HomeMain"
        component={HomeScreen}
        options={{ title: 'Smart Barber AI' }}
      />
      <Stack.Screen
        name="Book"
        component={BookScreen}
        options={{ title: 'Book Appointment' }}
      />
      <Stack.Screen
        name="AIStudio"
        component={AIStudioScreen}
        options={{ title: 'AI Style Studio' }}
      />
    </Stack.Navigator>
  );
}

function AdminTabNavigator({ screenOptions }) {
  return (
    <Tab.Navigator screenOptions={screenOptions}>
      <Tab.Screen
        name="AdminOverview"
        options={{
          title: 'Overview',
          tabBarIcon: ({ color, size }) => <BarChart3 color={color} size={size} />,
        }}
      >
        {() => <AdminScreen section="overview" />}
      </Tab.Screen>
      <Tab.Screen
        name="AdminBookings"
        options={{
          title: 'Bookings',
          tabBarIcon: ({ color, size }) => <Calendar color={color} size={size} />,
        }}
      >
        {() => <AdminScreen section="bookings" />}
      </Tab.Screen>
      <Tab.Screen
        name="AdminUsersAI"
        options={{
          title: 'Users & AI',
          tabBarIcon: ({ color, size }) => <Users color={color} size={size} />,
        }}
      >
        {() => <AdminScreen section="users_ai" />}
      </Tab.Screen>
      <Tab.Screen
        name="AdminPayments"
        options={{
          title: 'Cash/Online',
          tabBarIcon: ({ color, size }) => <Banknote color={color} size={size} />,
        }}
      >
        {() => <AdminScreen section="payments" />}
      </Tab.Screen>
      <Tab.Screen
        name="AdminStaff"
        options={{
          title: 'Staff/Logs',
          tabBarIcon: ({ color, size }) => <Scissors color={color} size={size} />,
        }}
      >
        {() => <AdminScreen section="staff_audit" />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}

function RootNavigator() {
  const { user, loading, logout } = useAuth();

  if (loading) return null;
  if (!user) return <AuthScreen />;

  const headerRight = () => (
    <TouchableOpacity
      onPress={logout}
      style={{ marginRight: 14, flexDirection: 'row', alignItems: 'center', gap: 4 }}
    >
      <LogOut color={COLORS.brass} size={18} />
      <Text style={{ color: COLORS.brass, fontSize: 12, fontWeight: '700' }}>Out</Text>
    </TouchableOpacity>
  );

  const screenOptions = {
    headerStyle: { backgroundColor: COLORS.obsidian },
    headerTintColor: '#FFFFFF',
    headerRight,
    tabBarActiveTintColor: COLORS.brass,
    tabBarInactiveTintColor: '#9CA3AF',
    tabBarStyle: { backgroundColor: COLORS.obsidian, borderTopColor: '#1F2937' },
  };

  if (user.role === 'admin') {
    return <AdminTabNavigator screenOptions={screenOptions} />;
  }

  return (
    <Tab.Navigator screenOptions={screenOptions}>
      <Tab.Screen
        name="Home"
        options={{
          headerShown: false,
          title: 'Home',
          tabBarIcon: ({ color, size }) => <Home color={color} size={size} />,
        }}
      >
        {() => <HomeStackNavigator headerRight={headerRight} />}
      </Tab.Screen>
      <Tab.Screen
        name="ServicesBook"
        component={BookScreen}
        options={{
          title: 'Book & Services',
          tabBarIcon: ({ color, size }) => <Scissors color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="AIStudioTab"
        component={AIStudioScreen}
        options={{
          title: 'AI Studio',
          tabBarIcon: ({ color, size }) => <Camera color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => <User color={color} size={size} />,
        }}
      />
    </Tab.Navigator>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>
    </AuthProvider>
  );
}
