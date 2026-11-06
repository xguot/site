<script lang="ts">
	import { useGT, useLocale } from 'gt-svelte';
	import { setLang } from '$lib/gt';

	const gt = useGT();
	const getLocale = useLocale();
	const isZh = $derived(getLocale() === 'zh');

	function toggle() {
		void setLang(getLocale() === 'zh' ? 'en' : 'zh');
	}
</script>

<button
	type="button"
	onclick={toggle}
	aria-label={gt('Switch to Chinese', { $context: 'langLabel' })}
	class="text-xs tracking-wide text-cloud-dim transition-colors hover:text-cloud"
	>{isZh ? 'EN' : '中文'}</button
>
