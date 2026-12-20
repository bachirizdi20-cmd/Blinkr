import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Svg, { Circle, Path } from 'react-native-svg';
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

function NavIcon({ name, color }: { name: 'profile' | 'chat' | 'search' | 'flame' | 'home'; color: string }) {
  const common = { stroke: color, strokeWidth: 2.05, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={36} height={36} viewBox="0 0 24 24" {...common}>
      {name === 'profile' && (
        <>
          <Circle cx="12" cy="7.5" r="4.1" />
          <Path d="M3.8 21c.65-4.25 3.75-6.55 8.2-6.55s7.55 2.3 8.2 6.55" />
        </>
      )}
      {name === 'chat' && (
        <Path d="M21 11.5a8.4 8.4 0 0 1-8.9 8.4 9.2 9.2 0 0 1-4-.9L3 20l1.2-4.5a8.3 8.3 0 1 1 16.8-4Z" />
      )}
      {name === 'search' && (
        <>
          <Circle cx="10.8" cy="10.8" r="7.1" />
          <Path d="m16.1 16.1 5 5" />
        </>
      )}
      {name === 'flame' && (
        <Path d="M12.1 22c4.2 0 7.1-3.1 7.1-7.2 0-3.2-1.7-5.8-4.3-8.8.1 2.7-1 4.1-2.1 4.7C12.8 6.7 10.2 3.7 7.1 2c.7 4.2-.5 6.3-2.1 8.5C3.7 12.4 3 14 3 15.7 3 19.3 6.2 22 9.7 22c-1.1-1-1.7-2.2-1.7-3.6 0-1.8 1.1-3.2 2.8-4.8.1 2 1.1 3.1 2.2 4.2.9 1 1.1 2.7-.9 4.2Z" />
      )}
      {name === 'home' && (
        <Path d="m3 10 9-7 9 7v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 20V10Zm6 11.5v-7h6v7" />
      )}
    </Svg>
  );
}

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
      sceneContainerStyle={{ backgroundColor: '#090C12' }}
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          position: 'absolute',
          left: 14,
          right: 14,
          bottom: 0,
          marginHorizontal: 0,
          marginBottom: 0,
          height: 62 + safeBottom,
          minHeight: 62 + safeBottom,
          maxHeight: 62 + safeBottom,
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
        name="Profile"
        options={{ title: 'الملف الشخصي', tabBarIcon: ({ color }) => <NavIcon name="profile" color={color} /> }}
        component={ProfileStackScreen}
      />
      <Tab.Screen
        name="Chats"
        options={{
          title: 'المحادثات',
          tabBarIcon: ({ color }) => <NavIcon name="chat" color={color} />,
          tabBarBadge: totalUnread > 0 ? totalUnread : undefined,
          tabBarBadgeStyle: { backgroundColor: '#55D6A5', color: '#000000', fontSize: 10, minWidth: 16, height: 16, lineHeight: 16 },
        }}
        component={ChatsStackScreen}
      />
      <Tab.Screen
        name="Search"
        options={{ title: 'بحث', tabBarIcon: ({ color }) => <NavIcon name="search" color={color} /> }}
        component={SearchStackScreen}
      />
      <Tab.Screen
        name="Trending"
        options={{ title: 'رائج', tabBarIcon: ({ color }) => <NavIcon name="flame" color={color} /> }}
        component={TrendingStackScreen}
      />
      <Tab.Screen
        name="Home"
        options={{ title: 'الرئيسية', tabBarIcon: ({ color }) => <NavIcon name="home" color={color} /> }}
        component={HomeStackScreen}
      />
    </Tab.Navigator>
  );
}
