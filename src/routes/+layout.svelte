<script lang="ts">
	import '../app.css';
	import { GTProvider } from 'gt-svelte';
	import LayoutContent from '$lib/components/LayoutContent.svelte';
	import { gt } from '$lib/gt';

	let { children } = $props();
</script>

<GTProvider runtime={gt}>
	<LayoutContent>{@render children()}</LayoutContent>
</GTProvider>
