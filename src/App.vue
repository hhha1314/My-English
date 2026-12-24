<script setup lang="ts">
import { onMounted } from 'vue';
import BottomNav from '@/components/BottomNav.vue';
import { applyAppUpdate, pwaState } from '@/pwa';
import { useSentences } from '@/store/useSentences';
import { useSongs } from '@/store/useSongs';
import { useTrainings } from '@/store/useTrainings';

const store = useSentences();
const songStore = useSongs();
const trainingStore = useTrainings();
onMounted(() => {
  void store.load();
  void songStore.load();
  void trainingStore.load();
});
</script>

<template>
  <div class="app-shell">
    <div v-if="pwaState.offline" class="offline-banner">
      <template v-if="pwaState.offlineReady">
        离线模式：本地句库、专题、复习与听说训练可用；豆包陪练等联网功能不可用。
      </template>
      <template v-else>
        当前离线，且离线缓存尚未就绪：请先联网打开一次本页面完成初始化。
      </template>
    </div>
    <div v-if="pwaState.updateReady" class="update-banner">
      发现新版本
      <button class="btn small" @click="applyAppUpdate">立即刷新</button>
    </div>
    <main class="app-main">
      <router-view />
    </main>
    <BottomNav />
  </div>
</template>
