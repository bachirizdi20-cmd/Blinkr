import React from 'react';
import { View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ContentStackParamList } from './types';
import DetailScreen from '../screens/DetailScreen';
import DetailScreenErrorBoundary from '../components/DetailScreenErrorBoundary';
import ScreenDiagnostics from '../components/ScreenDiagnostics';
import BookDetailScreen from '../screens/BookDetailScreen';
import AuthorBooksScreen from '../screens/AuthorBooksScreen';
import ComicCreatorScreen from '../screens/ComicCreatorScreen';
import SeasonScreen from '../screens/SeasonScreen';
import PersonScreen from '../screens/PersonScreen';
import HistoryPersonScreen from '../screens/HistoryPersonScreen';
import CategoryListScreen from '../screens/CategoryListScreen';
import ListsScreen from '../screens/ListsScreen';
import ListDetailScreen from '../screens/ListDetailScreen';
import DiaryScreen from '../screens/DiaryScreen';
import LikesScreen from '../screens/LikesScreen';
import ReviewsScreen from '../screens/ReviewsScreen';
import AllReviewsScreen from '../screens/AllReviewsScreen';
import EditProfileScreen from '../screens/EditProfileScreen';
import SettingsScreen from '../screens/SettingsScreen';
import LanguagePickerScreen from '../screens/LanguagePickerScreen';
import ReviewModalScreen from '../screens/ReviewModalScreen';
import AddToListScreen from '../screens/AddToListScreen';
import CreateScreen from '../screens/CreateScreen';
import SearchScreen from '../screens/SearchScreen';
import ConversationScreen from '../screens/ConversationScreen';
import PeopleScreen from '../screens/PeopleScreen';
import UserProfileScreen from '../screens/UserProfileScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import { colors } from '../lib/theme';

const Stack = createNativeStackNavigator<ContentStackParamList>();

function withScreenDiagnostics(screenName: string, Screen: React.ComponentType<any>) {
  return function DiagnosedScreen(props: any) {
    return <ScreenDiagnostics screenName={screenName}><Screen {...props} /></ScreenDiagnostics>;
  };
}

const MovieOrSeriesDetailRoute = withScreenDiagnostics('Detail (movie/tv)', DetailScreen);
const BookDetailRoute = withScreenDiagnostics('BookDetail', BookDetailScreen);
const CategoryListRoute = withScreenDiagnostics('CategoryList (See All movies/tv)', CategoryListScreen);
const SearchRoute = withScreenDiagnostics('Search (See All books)', SearchScreen);
const CreateRoute = withScreenDiagnostics('Create', CreateScreen);
const SettingsRoute = withScreenDiagnostics('Settings', SettingsScreen);

function MovieOrSeriesDetailScreen() {
  return <DetailScreenErrorBoundary><MovieOrSeriesDetailRoute /></DetailScreenErrorBoundary>;
}

function BookDetailScreenRoute() {
  return <DetailScreenErrorBoundary><BookDetailRoute /></DetailScreenErrorBoundary>;
}

const headerOptions = {
  headerStyle: { backgroundColor: colors.bg },
  headerTintColor: colors.text,
  headerTitleStyle: { fontWeight: '800' as const },
  headerShadowVisible: false,
};

interface Props {
  initialRouteName: keyof ContentStackParamList;
  HomeComponent: React.ComponentType<any>;
}

export default function ContentStackNavigator({ initialRouteName, HomeComponent }: Props) {
  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <Stack.Navigator
        id={`${String(initialRouteName)}Stack`}
        initialRouteName={initialRouteName}
        screenOptions={{
          ...headerOptions,
          gestureEnabled: true,
          animation: 'none',
          // Keep every nested stack scene bounded by its navigator so screens
          // with ScrollView/FlatList content can measure and render correctly.
          contentStyle: { flex: 1, minHeight: 0 },
        }}
      >
      <Stack.Screen name="HomeMain" component={HomeComponent} options={{ headerShown: false }} />
      <Stack.Screen name="ChatsMain" component={HomeComponent} options={{ headerShown: false }} />
      <Stack.Screen name="WatchlistMain" component={HomeComponent} options={{ headerShown: false }} />
      <Stack.Screen name="ProfileMain" component={HomeComponent} options={{ headerShown: false }} />
      <Stack.Screen name="Detail" component={MovieOrSeriesDetailScreen} options={{ headerShown: false }} />
      <Stack.Screen name="BookDetail" component={BookDetailScreenRoute} options={{ headerShown: false }} />
      <Stack.Screen name="AuthorBooks" component={AuthorBooksScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ComicCreator" component={ComicCreatorScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Season" component={SeasonScreen} options={{ title: '' }} />
      <Stack.Screen name="Person" component={PersonScreen} options={{ title: '' }} />
      <Stack.Screen name="HistoryPerson" component={HistoryPersonScreen} options={{ headerShown: false }} />
      <Stack.Screen name="CategoryList" component={CategoryListRoute} options={({ route }: any) => ({ title: route.params?.title ?? '' })} />
      <Stack.Screen name="Search" component={SearchRoute} options={{ headerShown: false }} />
      <Stack.Screen name="Conversation" component={ConversationScreen} options={{ headerShown: false }} />
      <Stack.Screen name="People" component={PeopleScreen} options={{ headerShown: false }} />
      <Stack.Screen name="UserProfile" component={UserProfileScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Settings" component={SettingsRoute} options={{ headerShown: false }} />
      <Stack.Screen name="LanguagePicker" component={LanguagePickerScreen} options={{ headerShown: false }} />
      <Stack.Screen name="CreateMain" component={CreateRoute} options={{ headerShown: false }} />
      <Stack.Screen name="Lists" component={ListsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ListDetail" component={ListDetailScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Diary" component={DiaryScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Likes" component={LikesScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Reviews" component={ReviewsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="AllReviews" component={AllReviewsScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="EditProfile"
        component={EditProfileScreen}
        options={{ headerShown: false, presentation: 'modal' }}
      />
      <Stack.Screen
        name="ReviewModal"
        component={ReviewModalScreen}
        options={{ headerShown: false, presentation: 'modal' }}
      />
      <Stack.Screen
        name="AddToList"
        component={AddToListScreen}
        options={{ headerShown: false, presentation: 'modal' }}
      />
      </Stack.Navigator>
    </View>
  );
}
