<script lang="ts">
	import '../app.css';
	import { GTProvider } from 'gt-svelte';
	import LayoutContent from '$lib/components/LayoutContent.svelte';
	import '$lib/gt';

	let { children } = $props();
</script>

<GTProvider>
	<LayoutContent>{@render children()}</LayoutContent>
</GTProvider>
