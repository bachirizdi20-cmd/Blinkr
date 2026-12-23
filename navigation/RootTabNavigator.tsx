import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ContentStackNavigator from './ContentStack';
import HomeScreen from '../screens/HomeScreen';
import TrendingScreen from '../screens/TrendingScreen';
import ChatsScreen from '../screens/ChatsScreen';
import SearchScreen from '../screens/SearchScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import ProfileScreen from '../screens/ProfileScreen';
import { trpc } from '../lib/trpc';
import { useAuth } from '../hooks/use-auth';
import { colors } from '../lib/theme';

const Tab = createBottomTabNavigator();

function MessagesTabIcon({ color, focused }: { color: string; focused: boolean }) {
  const stroke = color;
  return (
    <Svg width={24} height={24} viewBox="0 0 64 64" fill="none">
      <Path
        d="M9 18 Q9 11 17 11 H39 Q47 11 47 19 V32 Q47 39 39 39 H24 L12 49 V39 Q9 36 9 32Z"
        fill={focused ? color : 'none'}
        stroke={stroke}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <Path
        d="M24 45 H42 Q53 45 53 34 V26"
        fill="none"
        stroke={stroke}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function HomeTabIcon({ color, focused }: { color: string; focused: boolean }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 64 64">
      {focused ? (
        <>
          <Path
            d="M10 29 32 9 54 29 V49 Q54 55 48 55 H16 Q10 55 10 49Z"
            fill={color}
            stroke={color}
            strokeWidth={3.2}
            strokeLinejoin="round"
          />
          <Path
            d="M26 55 V43 Q26 37 32 37 Q38 37 38 43 V55Z"
            fill={colors.bg}
          />
        </>
      ) : (
        <>
          <Path
            d="M10 29 32 9 54 29 V49 Q54 55 48 55 H16 Q10 55 10 49Z"
            fill="none"
            stroke={color}
            strokeWidth={3.2}
            strokeLinejoin="round"
          />
          <Path
            d="M26 55 V43 Q26 37 32 37 Q38 37 38 43 V55"
            fill="none"
            stroke={color}
            strokeWidth={3.2}
            strokeLinecap="round"
          />
        </>
      )}
    </Svg>
  );
}

function ProfileFallbackIcon({ color }: { color: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 64 64">
      <Path
        d="M32 7c-9 0-14 7-14 15 0 7 5 12 14 12s14-5 14-12C46 14 41 7 32 7Z"
        fill={color}
      />
      <Path
        d="M8 57c3-12 10-18 24-18s21 6 24 18c-15 5-33 5-48 0Z"
        fill={color}
      />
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

function NotificationsStackScreen() {
  return <ContentStackNavigator initialRouteName="Notifications" HomeComponent={NotificationsScreen} />;
}

function ProfileStackScreen() {
  return <ContentStackNavigator initialRouteName="ProfileMain" HomeComponent={ProfileScreen} />;
}

export default function RootTabNavigator() {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'web' ? 4 : 4);
  const tabBarHeight = 48 + bottomInset;
  const { user } = useAuth();
  const conversationsQuery = trpc.social.conversations.useQuery(undefined, { enabled: Boolean(user), retry: 1, refetchInterval: 5000 });
  const totalUnread = conversationsQuery.data?.reduce((total, conversation) => total + conversation.unreadCount, 0) ?? 0;
  const notificationsQuery = trpc.social.notifications.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const unreadNotifications = notificationsQuery.data?.filter((item) => !item.readAt).length ?? 0;

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.bg,
          borderTopColor: '#171C24',
          borderTopWidth: StyleSheet.hairlineWidth,
          height: tabBarHeight,
          paddingBottom: bottomInset,
          paddingTop: 2,
          elevation: 6,
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textDim,
        tabBarShowLabel: false,
        tabBarIconStyle: { marginTop: 0 },
        tabBarItemStyle: { paddingVertical: 0 },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tab.Screen
        name="Home"
        options={{ title: 'الرئيسية', tabBarIcon: ({ color, focused }) => <HomeTabIcon color={color} focused={focused} /> }}
        component={HomeStackScreen}
      />
      <Tab.Screen
        name="Trending"
        options={{ title: "رائج", tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? "flame" : "flame-outline"} size={22} color={color} /> }}
        component={TrendingStackScreen}
      />
      <Tab.Screen
        name="Chats"
        options={{
          title: 'المحادثات',
          tabBarIcon: ({ color, focused }) => <MessagesTabIcon color={color} focused={focused} />,
          tabBarBadge: totalUnread > 0 ? totalUnread : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.danger, color: '#fff', fontSize: 10, minWidth: 16, height: 16, lineHeight: 16 },
        }}
        component={ChatsStackScreen}
      />
      <Tab.Screen
        name="Search"
        options={{
          title: 'بحث',
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'search' : 'search-outline'} size={22} color={color} />,
        }}
        component={SearchStackScreen}
      />
      <Tab.Screen
        name="Notifications"
        options={{
          title: 'الإشعارات',
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? 'notifications' : 'notifications-outline'} size={22} color={color} />,
          tabBarBadge: unreadNotifications > 0 ? (unreadNotifications > 99 ? '99+' : unreadNotifications) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.accent, color: colors.bg, fontSize: 10, minWidth: 16, height: 16, lineHeight: 16 },
        }}
        component={NotificationsStackScreen}
      />
      <Tab.Screen
        name="Profile"
        options={{ title: 'الملف الشخصي', tabBarIcon: ({ color }) => <ProfileFallbackIcon color={color} /> }}
        component={ProfileStackScreen}
      />
    </Tab.Navigator>
  );
}
