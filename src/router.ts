import { createRouter, createWebHashHistory } from 'vue-router';
import HomeView from '@/views/HomeView.vue';
import LibraryView from '@/views/LibraryView.vue';
import TrainingView from '@/views/TrainingView.vue';
import LearningView from '@/views/LearningView.vue';
import ReviewView from '@/views/ReviewView.vue';
import ProfileView from '@/views/ProfileView.vue';
import FavoritesView from '@/views/FavoritesView.vue';
import ScenesView from '@/views/ScenesView.vue';
import SongsView from '@/views/SongsView.vue';
import ReviewStatsView from '@/views/ReviewStatsView.vue';
import DoubaoView from '@/views/DoubaoView.vue';
import ExpressionView from '@/views/ExpressionView.vue';
import TopicView from '@/views/TopicView.vue';
import TopicReviewView from '@/views/TopicReviewView.vue';
import ExpressionHubView from '@/views/ExpressionHubView.vue';

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/library', name: 'library', component: LibraryView },
    { path: '/training', name: 'training', component: TrainingView },
    { path: '/learn', name: 'learn', component: LearningView },
    { path: '/review', name: 'review', component: ReviewView },
    { path: '/favorites', name: 'favorites', component: FavoritesView },
    { path: '/scenes', name: 'scenes', component: ScenesView },
    { path: '/songs', name: 'songs', component: SongsView },
    { path: '/review-stats', name: 'review-stats', component: ReviewStatsView },
    { path: '/doubao', name: 'doubao', component: DoubaoView },
    { path: '/expression', name: 'expression', component: ExpressionView },
    { path: '/topics', name: 'topics', component: TopicView },
    { path: '/topic-review', name: 'topic-review', component: TopicReviewView },
    { path: '/expressions', name: 'expressions', component: ExpressionHubView },
    { path: '/profile', name: 'profile', component: ProfileView },
  ],
});
