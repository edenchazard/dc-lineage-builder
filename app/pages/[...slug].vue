<template>
  <p>Oopsy woopsy...</p>
</template>

<script setup lang="ts">
useSeoMeta({
  title: 'Not Found',
});

const event = useRequestEvent();

if (event) {
  setResponseStatus(event, 404, 'Page Not Found');
}
</script>
