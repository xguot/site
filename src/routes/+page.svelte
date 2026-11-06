<script lang="ts">
	import { asset } from '$app/paths';
	import ResearchCard from '$lib/components/ResearchCard.svelte';
	import NameExplanation from '$lib/components/NameExplanation.svelte';
	import ExperienceCard from '$lib/components/ExperienceCard.svelte';
	import ProjectCard from '$lib/components/ProjectCard.svelte';
	import { msg, useGT, useMessages } from 'gt-svelte';

	const gt = useGT();
	const messages = useMessages();

	const research = [
		{
			id: 'qudec',
			name: 'qudec',
			link: 'https://github.com/xguot/qudec',
			featured: true,
			evaluation: true,
			title: msg('qudec · Quantum LDPC decoding', { $format: 'STRING', $context: 'research.qudec.title' }),
			context: msg('Independent research · Jul 2026–present', {
				$format: 'STRING', $context: 'research.qudec.context',
			}),
			description: msg(
				'LP and batched ADMM decoders for bivariate bicycle codes, evaluated against BP+OSD under increasingly realistic noise.',
				{ $format: 'STRING', $context: 'research.qudec.description' }
			),
			method: msg(
				'Parity-polytope relaxations, with two-slice projection for batched PyTorch ADMM. Small-code checks use exhaustive minimum-weight baselines and LP objective comparisons.',
				{ $format: 'STRING', $context: 'research.qudec.method' }
			),
			evaluationText: msg(
				'LP: [[144,12,12]] under code-capacity noise. ADMM: [[72,12,6]] with time-expanded detectors under phenomenological noise, followed by circuit-level sweeps.',
				{ $format: 'STRING', $context: 'research.qudec.evaluation' }
			),
			finding: msg(
				'LLR normalization and penalty tuning strongly affected performance. Weighted ADMM improved one primary test cell, but showed no consistent advantage over BP+OSD across the broader sweep.',
				{ $format: 'STRING', $context: 'research.qudec.finding' }
			),
		},
		{
			id: 'lensless',
			name: 'lensless-recon',
			link: 'https://github.com/xguot/lensless-recon',
			title: msg('Constrained image reconstruction', { $format: 'STRING', $context: 'research.lensless.title' }),
			context: msg('Yale · Prof. Mengxia Liu’s group', { $format: 'STRING', $context: 'research.lensless.context' }),
			description: msg(
				'Recovering 81 spectral bands and four Stokes channels from a single lensless speckle image using physical constraints and sparsity priors.',
				{ $format: 'STRING', $context: 'research.lensless.description' }
			),
			method: msg(
				'A consensus ADMM solver in PyTorch, combining spectral-sparsity proximal updates with projection onto the physically admissible Stokes cone; executed on Rivanna GPUs.',
				{ $format: 'STRING', $context: 'research.lensless.method' }
			),
			finding: msg(
				'The coherency matrix connects polarization constraints to positive semidefiniteness. This work shaped my interest in how physical structure constrains inference from incomplete measurements.',
				{ $format: 'STRING', $context: 'research.lensless.finding' }
			),
		},
		{
			id: 'prism',
			name: 'prism',
			link: 'https://github.com/xguot/prism',
			title: msg('Covariance-constrained imputation', { $format: 'STRING', $context: 'research.prism.title' }),
			context: msg('UVA BAL Lab · Prof. Xin Cynthia Tong', {
				$format: 'STRING', $context: 'research.prism.context',
			}),
			description: msg(
				'PRISM adjusts missing-data imputations toward a model-implied covariance structure through constrained projection.',
				{ $format: 'STRING', $context: 'research.prism.description' }
			),
			method: msg(
				'A C++17/RcppArmadillo solver with projected gradient updates and first-order stationarity diagnostics. Supported by a $5,000 Double Hoo Research Grant.',
				{ $format: 'STRING', $context: 'research.prism.method' }
			),
			finding: msg(
				'In a separate exploratory three-qubit tomography study, random-forest imputation offered no benefit over a linear baseline; density-matrix projection enforced positivity and unit trace.',
				{ $format: 'STRING', $context: 'research.prism.finding' }
			),
		},
	];
	const experience = [
		{
			id: 'yale',
			link: 'https://engineering.yale.edu/research-and-faculty/faculty-directory/mengxia-liu',
			date: msg('Feb 2026–present', { $format: 'STRING', $context: 'exp.yale.date' }),
			title: msg('Research Assistant', { $format: 'STRING', $context: 'exp.yale.title' }),
			company: msg('Yale · Mengxia Liu’s group', { $format: 'STRING', $context: 'exp.yale.company' }),
		},
		{
			id: 'prism',
			link: 'https://github.com/xguot/prism',
			date: msg('Apr 2026–present', { $format: 'STRING', $context: 'exp.prism.date' }),
			title: msg('Research Assistant', { $format: 'STRING', $context: 'exp.prism.title' }),
			company: msg('UVA BAL Lab · Xin Cynthia Tong', { $format: 'STRING', $context: 'exp.prism.company' }),
		},
		{
			id: 'ke',
			link: 'https://engineering.virginia.edu/faculty/liqin-ke',
			description: true,
			date: msg('Oct 2025–present', { $format: 'STRING', $context: 'exp.ke.date' }),
			title: msg('Research Assistant', { $format: 'STRING', $context: 'exp.ke.title' }),
			company: msg('UVA · Liqin Ke’s group', { $format: 'STRING', $context: 'exp.ke.company' }),
			descriptionText: msg(
				'Built RareEarth DB, connecting 4,648 magnetic-anisotropy measurements with crystal structures for DFT research.',
				{ $format: 'STRING', $context: 'exp.ke.description' }
			),
		},
		{
			id: 'biocomplexity',
			link: 'https://biocomplexity.virginia.edu/',
			description: true,
			date: msg('May–Aug 2026', { $format: 'STRING', $context: 'exp.biocomplexity.date' }),
			title: msg('Research Intern', { $format: 'STRING', $context: 'exp.biocomplexity.title' }),
			company: msg('UVA Biocomplexity Institute · Abhijin Adiga', {
				$format: 'STRING', $context: 'exp.biocomplexity.company',
			}),
			descriptionText: msg(
				'Worked on LLM workflow planning, dependency-graph verification, and removal of redundant computation.',
				{ $format: 'STRING', $context: 'exp.biocomplexity.description' }
			),
		},
	];
	const projects = [
		{
			id: 'stim',
			link: 'https://github.com/quantumlib/Stim/pull/1099',
			title: msg('Stim', { $format: 'STRING', $context: 'proj.stim.title' }),
			description: msg(
				'Submitted PR #1099 to the quantum stabilizer circuit simulator. Under maintainer review.',
				{ $format: 'STRING', $context: 'proj.stim.description' }
			),
		},
		{
			id: 'difi',
			link: 'https://github.com/xguot/difi',
			thumbnail: '/difi-preview.webp',
			demo: '/difi-demo.gif',
			hnLink: 'https://news.ycombinator.com/item?id=46870917',
			title: msg('difi', { $format: 'STRING', $context: 'proj.difi.title' }),
			description: msg(
				'A keyboard-driven Git diff review tool in Go, with editor-aware navigation.',
				{ $format: 'STRING', $context: 'proj.difi.description' }
			),
		},
		{
			id: 'neovim',
			link: 'https://github.com/neovim/neovim/pulls?q=is%3Apr+author%3Axguot',
			title: msg('Neovim', { $format: 'STRING', $context: 'proj.neovim.title' }),
			description: msg(
				'Contributions to Lua state and environment-variable configuration in the editor’s core.',
				{ $format: 'STRING', $context: 'proj.neovim.description' }
			),
		},
	];
</script>

<section id="about" aria-labelledby="about-heading" class="page-section">
	<h2 id="about-heading" class="section-heading">{gt('About', { $format: 'STRING', $context: 'nav.about' })}</h2>
	<NameExplanation />
	<p class="text-lg leading-relaxed text-pretty text-cloud">
		{gt('I’m a Computer Science undergraduate at UVA working on quantum error correction and constrained optimization.', {
			$format: 'STRING', $context: 'about1',
		})}
	</p>
	<p class="mt-4 leading-relaxed text-pretty text-cloud-dim">
		{gt(
			'My work grew from constrained image reconstruction at Yale into quantum LDPC decoding. I’m interested in the guarantees and limits of optimization-based decoders under realistic noise.',
			{ $format: 'STRING', $context: 'about2' }
		)}
	</p>
	<p class="mt-4 leading-relaxed text-cloud-dim">
		{gt('AFK I do Muay Thai with my ', { $format: 'STRING', $context: 'about2a' })}{gt('sheltie', {
			$format: 'STRING', $context: 'about2sheltie',
		})}
		<a
			href={asset('/winter.JPG')}
			target="_blank"
			rel="noreferrer"
			class="text-link"
			aria-label={gt('Meet my sheltie', { $format: 'STRING', $context: 'pet' })}
			>∪･ω･∪</a
		>
	</p>
</section>

<section id="research" aria-labelledby="research-heading" class="page-section">
	<h2 id="research-heading" class="section-heading">
		{gt('Selected research', { $format: 'STRING', $context: 'sections.research' })}
	</h2>
	<div class="space-y-7">
		{#each research as item (item.id)}
			<ResearchCard
				name={item.name}
				title={messages(item.title)}
				context={messages(item.context)}
				description={messages(item.description)}
				method={messages(item.method)}
				finding={messages(item.finding)}
				evaluation={item.evaluation ? messages(item.evaluationText) : undefined}
				link={item.link}
				featured={item.featured}
			/>
		{/each}
	</div>
</section>

<section id="experience" aria-labelledby="experience-heading" class="page-section">
	<h2 id="experience-heading" class="section-heading">
		{gt('Experience', { $format: 'STRING', $context: 'sections.experience' })}
	</h2>
	<div class="space-y-6">
		{#each experience as item (item.id)}
			<ExperienceCard
				title={messages(item.title)}
				company={messages(item.company)}
				date={messages(item.date)}
				description={item.description ? messages(item.descriptionText) : undefined}
				link={item.link}
			/>
		{/each}
	</div>
</section>

<section id="projects" aria-labelledby="software-heading" class="page-section">
	<h2 id="software-heading" class="section-heading">
		{gt('Selected software', { $format: 'STRING', $context: 'sections.projects' })}
	</h2>
	<div class="space-y-7">
		{#each projects as item (item.id)}
			<ProjectCard
				title={messages(item.title)}
				description={messages(item.description)}
				link={item.link}
				thumbnail={item.thumbnail}
				demo={item.demo}
				hnLink={item.hnLink}
			/>
		{/each}
	</div>
	<a
		class="text-link mt-6 inline-block text-sm"
		href="https://github.com/xguot?tab=repositories"
		target="_blank"
		rel="noreferrer"
		>{gt('More on GitHub', { $format: 'STRING', $context: 'viewAll' })} <span aria-hidden="true">↗</span></a
	>
</section>

<section id="talks" aria-labelledby="talks-heading" class="page-section">
	<h2 id="talks-heading" class="section-heading">{gt('Talks', { $format: 'STRING', $context: 'sections.talks' })}</h2>
	<article class="flex items-start gap-5">
		<img
			src="/cyberchat.jpg"
			alt=""
			width="120"
			height="68"
			loading="lazy"
			decoding="async"
			class="mt-1 hidden w-28 rounded border border-cloud/10 sm:block"
		/>
		<div>
			<h3 class="leading-snug font-medium text-cloud">
				{gt('Cyber Chat · Quantum computing & cryptography', { $format: 'STRING', $context: 'talk.title' })}
			</h3>
			<p class="mt-2 text-sm leading-relaxed text-cloud-dim">
				{gt('An introduction to quantum computation, reversible computing, and Shor’s algorithm.', {
					$format: 'STRING', $context: 'talk.description',
				})}
			</p>
			<div class="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
				<a
					class="text-link"
					href="https://youtu.be/6Ay2lwDMxpI"
					target="_blank"
					rel="noreferrer"
					>{gt('5-minute talk', { $format: 'STRING', $context: 'talk.short' })} <span aria-hidden="true">↗</span></a
				>
				<a
					class="text-link"
					href="https://youtu.be/lS-xTCjV5kc"
					target="_blank"
					rel="noreferrer"
					>{gt('15-minute version', { $format: 'STRING', $context: 'talk.extended' })} <span aria-hidden="true">↗</span></a
				>
			</div>
		</div>
	</article>
</section>

<section aria-labelledby="background-heading" class="page-section">
	<h2 id="background-heading" class="section-heading">
		{gt('Education & honors', { $format: 'STRING', $context: 'sections.background' })}
	</h2>
	<div class="space-y-5 text-sm">
		<div>
			<p class="font-medium text-cloud">{gt('B.A. in Computer Science, UVA', { $format: 'STRING', $context: 'background.degree' })}</p>
			<p class="mt-1 text-cloud-dim">{gt('Expected May 2027', { $format: 'STRING', $context: 'background.graduation' })}</p>
			<p class="mt-2 leading-relaxed text-cloud-dim">
				{gt('Graduate Quantum Computing · PHYS 5880, Israel Klich', {
					$format: 'STRING', $context: 'background.course',
				})}
			</p>
		</div>
		<p class="font-medium text-cloud">
			{gt('Double Hoo Research Grant · $5,000', { $format: 'STRING', $context: 'background.award' })}
			<span class="ml-2 font-normal text-cloud-dim">
				{gt('2026', { $format: 'STRING', $context: 'background.awardDate' })}
			</span>
		</p>
	</div>
</section>

<footer class="border-t border-cloud/10 pt-7 text-sm leading-relaxed">
	<div class="flex items-center justify-between gap-4 text-xs text-cloud-dim">
		<span>{gt('Built with Svelte', { $format: 'STRING', $context: 'footer' })}</span>
		<a class="text-link" href="#top">{gt('Back to top', { $format: 'STRING', $context: 'backToTop' })} <span aria-hidden="true">↑</span></a>
	</div>
</footer>
