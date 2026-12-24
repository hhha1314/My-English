<script setup lang="ts">
import { useRoute } from 'vue-router';

const items = [
  { name: 'home', path: '/', label: '首页', icon: '🏠' },
  { name: 'library', path: '/library', label: '句库', icon: '📚' },
  { name: 'songs', path: '/songs', label: '音乐', icon: '🎵' },
  { name: 'training', path: '/training', label: '训练', icon: '🎧' },
  { name: 'review', path: '/review', label: '复习', icon: '🔁' },
  { name: 'profile', path: '/profile', label: '我的', icon: '👤' },
];

const route = useRoute();
</script>

<template>
  <nav class="bottom-nav">
    <router-link
      v-for="it in items"
      :key="it.name"
      :to="it.path"
      class="nav-item"
      :class="{ active: route.path === it.path }"
    >
      <span class="nav-icon">{{ it.icon }}</span>
      <span class="nav-label">{{ it.label }}</span>
    </router-link>
  </nav>
</template>
