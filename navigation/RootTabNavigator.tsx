import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ContentStackNavigator from './ContentStack';
import HomeScreen from '../screens/HomeScreen';
import TrendingScreen from '../screens/TrendingScreen';
import ChatsScreen from '../screens/ChatsScreen';
import SearchScreen from '../screens/SearchScreen';
import ProfileScreen from '../screens/ProfileScreen';
import { trpc } from '../lib/trpc';
import { useAuth } from '../hooks/use-auth';

const Tab = createBottomTabNavigator();

function HomeStackScreen() {
  return <ContentStackNavigator initialRouteName="HomeMain" HomeComponent={HomeScreen} />;
}

function TrendingStackScreen() {
  return <ContentStackNavigator initialRouteName="TrendingMain" HomeComponent={TrendingScreen} />;
}

function ChatsStackScreen() {
  return <ContentStackNavigator initialRouteName="ChatsMain" HomeComponent={ChatsScreen} />;
}

function SearchStackScreen() {
  return <ContentStackNavigator initialRouteName="Search" HomeComponent={SearchScreen} />;
}

function ProfileStackScreen() {
  return <ContentStackNavigator initialRouteName="ProfileMain" HomeComponent={ProfileScreen} />;
}

export default function RootTabNavigator() {
  const insets = useSafeAreaInsets();
  const safeBottom = Math.max(insets.bottom, 0);
  const { user } = useAuth();
  const conversationsQuery = trpc.social.conversations.useQuery(undefined, {
    enabled: Boolean(user),
    retry: 1,
    refetchInterval: 5000,
  });
  const totalUnread = conversationsQuery.data?.reduce((total, conversation) => total + conversation.unreadCount, 0) ?? 0;

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        // Keep the capsule in the navigator's normal bottom layout. It should
        // sit flush with the screen edge instead of floating above an empty strip.
        tabBarStyle: {
          position: 'relative',
          left: 0,
          right: 0,
          bottom: 0,
          marginHorizontal: 14,
          marginBottom: 0,
          height: 64 + safeBottom,
          minHeight: 64 + safeBottom,
          maxHeight: 64 + safeBottom,
          backgroundColor: '#000000',
          borderTopWidth: 1,
          borderWidth: 1,
          borderColor: '#1D1D1D',
          borderRadius: 34,
          paddingTop: 0,
          paddingBottom: safeBottom,
          elevation: 0,
          shadowColor: 'transparent',
        },
        tabBarActiveTintColor: '#55D6A5',
        tabBarInactiveTintColor: '#F5F5F5',
        tabBarShowLabel: false,
        tabBarIconStyle: { marginTop: 0 },
        tabBarItemStyle: { paddingVertical: 0 },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tab.Screen
        name="Home"
        options={{ title: 'الرئيسية', tabBarIcon: ({ color }) => <Ionicons name="home-outline" size={30} color={color} /> }}
        component={HomeStackScreen}
      />
      <Tab.Screen
        name="Trending"
        options={{ title: 'رائج', tabBarIcon: ({ color }) => <Ionicons name="flame-outline" size={30} color={color} /> }}
        component={TrendingStackScreen}
      />
      <Tab.Screen
        name="Search"
        options={{ title: 'بحث', tabBarIcon: ({ color }) => <Ionicons name="search-outline" size={30} color={color} /> }}
        component={SearchStackScreen}
      />
      <Tab.Screen
        name="Chats"
        options={{
          title: 'المحادثات',
          tabBarIcon: ({ color }) => <Ionicons name="chatbubble-outline" size={30} color={color} />,
          tabBarBadge: totalUnread > 0 ? totalUnread : undefined,
          tabBarBadgeStyle: { backgroundColor: '#55D6A5', color: '#000000', fontSize: 10, minWidth: 16, height: 16, lineHeight: 16 },
        }}
        component={ChatsStackScreen}
      />
      <Tab.Screen
        name="Profile"
        options={{ title: 'الملف الشخصي', tabBarIcon: ({ color }) => <Ionicons name="person-outline" size={30} color={color} /> }}
        component={ProfileStackScreen}
      />
    </Tab.Navigator>
  );
}
