import adapter from '@sveltejs/adapter-auto';
import { gtPreprocess } from 'gt-svelte/preprocess';

export default {
	preprocess: [gtPreprocess()],
	kit: {
		adapter: adapter()
	}
};
