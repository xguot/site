<script lang="ts">
	import { useGT, useLocale, useSetLocale } from 'gt-svelte';
	import { setLang } from '$lib/gt';

	const gt = useGT();
	const locale = useLocale();
	const setLocale = useSetLocale();
	const isZh = $derived(locale.current === 'zh');

	function toggle() {
		void setLang(locale.current === 'zh' ? 'en' : 'zh', setLocale);
	}
</script>

<button
	type="button"
	onclick={toggle}
	aria-label={gt('Switch to Chinese', { $format: 'STRING', $context: 'langLabel' })}
	class="text-xs tracking-wide text-cloud-dim transition-colors hover:text-cloud"
	>{isZh ? 'EN' : '中文'}</button
>
