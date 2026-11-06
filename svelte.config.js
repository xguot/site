import adapter from '@sveltejs/adapter-auto';
import { gtSvelte } from 'gt-svelte/preprocessor';

export default {
	preprocess: [gtSvelte()],
	kit: {
		adapter: adapter()
	}
};
