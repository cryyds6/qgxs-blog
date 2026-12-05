import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { HeroMosaicConfig } from "@/types/config";
import { initHomeHeroDialogue } from "@/utils/home-hero-dialogue";
import {
	createHeroPhotoFramePaths,
	getHeroPinEndDistance,
} from "@/utils/home-hero-motion";
import { initHomeHeroRain } from "@/utils/home-hero-rain";
import { initHeroWater } from "@/utils/home-hero-water";
import { requestScrollTriggerRefresh } from "@/utils/scroll-trigger-refresh";

gsap.registerPlugin(ScrollTrigger);

const RAIN_ACTIVATE_TIME = 1.14;
/** 开篇收段：整幅荷塘缩小、落进下方拼合画框的终点（时间线单位） */
const COVER_SHRINK_END = 0.12;
/** 生灵层（鱼/涟漪/遮挡/蜻蜓）在碎块起飞前先隐去 */
const COVER_LIFE_FADE_TIME = 0.01;
const COVER_LIFE_FADE_DURATION = 0.07;
/** 宣纸托底比碎块先退：空出的格子直接透出下方舞台 */
const COVER_PAPER_FADE_TIME = 0.06;
const COVER_PAPER_FADE_DURATION = 0.06;
/** 同格荷塘碎块比照片碎片提前起飞的时间差 */
const POND_EXIT_LEAD = 0.03;
/** 荷塘碎块带 3D 旋转退场的时长 */
const POND_EXIT_DURATION = 0.08;
const DIALOGUE_REVEAL_TIME = 1.23;
const DIALOGUE_REVEAL_DURATION = 0.11;
const DIALOGUE_REVEAL_END_TIME =
	DIALOGUE_REVEAL_TIME + DIALOGUE_REVEAL_DURATION;
/** 问候气泡在角色升起一小截后冒出，仍落在 pin 结束的驻留段之前，解锁前一定看得到 */
const GREETING_REVEAL_TIME = DIALOGUE_REVEAL_TIME + 0.03;
const INTERACTION_HOLD_START = 1.46;
/** 角色在照片左下角探出时的上浮距离（px） */
const DIALOGUE_REVEAL_LIFT = 56;
/** 角色从照片左下角滑到视口左下角的终点：驻留段开始前必须到位，才能交给 sticky */
const DIALOGUE_SLIDE_END = INTERACTION_HOLD_START;
/** 整图拼合完成（0.75 隐藏碎片）后，导引线与纯色底同时由中点铺开，铺满才开始放大整图 */
const GUIDE_REVEAL_TIME = 0.75;
const GUIDE_REVEAL_DURATION = 0.16;
/** 竖线比横线晚一拍铺开，像先拉横向参考线再拉竖向 */
const GUIDE_VERTICAL_DELAY = 0.03;
/** 导引线铺满后的照片落位段：整图上移居中并收成照片尺寸 */
const PHOTO_SETTLE_TIME = GUIDE_REVEAL_TIME + GUIDE_REVEAL_DURATION;
const PHOTO_SETTLE_DURATION = 0.2;
/** 照片态的平面倾斜角度（参考落地照片的摆法，不做 3D 透视） */
const PHOTO_ROTATION = -3;
/** 叠加图自己的倾角：与照片反向一点，叠出「随手摆上去」的感觉 */
const PHOTO_OVERLAY_ROTATION = 5;
/** 叠加图滑入的起点：从照片盒底部再往下探半张图高 */
const PHOTO_OVERLAY_SLIDE_IN = 0.55;
/** 倾斜比平移多走的时长：转动贯穿整段平移、落位后再收一点，避免 3D 角度一把到位 */
const PHOTO_ROTATION_TAIL = 0.25;
/** 照片态尺寸相对虚线列宽 / 横线画幅高的比例，先撞到的约束生效 */
const PHOTO_WIDTH_RATIO = 0.62;
const PHOTO_HEIGHT_RATIO = 0.96;
/** 照片描边：粗细与图片圆角（rem），与 .home-hero__photo-frame / mosaic-complete 对齐 */
const PHOTO_FRAME_THICKNESS_REM = 0.5;
const PHOTO_FRAME_RADIUS_REM = 0.75;
/** 介绍面板与照片同批落位后淡入 */
const INTRO_REVEAL_TIME = PHOTO_SETTLE_TIME + PHOTO_SETTLE_DURATION;
/** 玩偶角点对齐用的微调：照片逆时针倾斜后真实左下角偏右偏下，玩偶再往左下挪一点 */
const DIALOGUE_CORNER_SHIFT_X = -40;
const DIALOGUE_CORNER_SHIFT_Y = 36;
/** 与 .g-guide 的 stroke-dasharray 一致：一个划 14 + 一个空 12 */
const GUIDE_DASH_PERIOD = 26;
/** 竖线视差走的周期数：位移恒为整周期，交接处的虚线相位才不会错位 */
const GUIDE_DASH_CYCLES = 2;
const GUIDE_DASH_FLOW = GUIDE_DASH_PERIOD * GUIDE_DASH_CYCLES;
let initialReloadHandled = false;

/**
 * navigation.type 描述的是「当前 document 是怎么来的」，Swup 导航不会改它：
 * 在别的页面按了 F5，之后再跳进首页，这里读到的仍然是 "reload"。而本模块恰好是在
 * 「进首页」那次导航里才第一次执行，于是 hero 的首次挂载会误判成「刚刷新了首页」。
 * 用 navigation.name（document 首次加载的 URL）与当前路径比对即可排除这种情况。
 */
function isInitialDocumentPath(navigationName: string) {
	try {
		return (
			new URL(navigationName, location.href).pathname === location.pathname
		);
	} catch {
		return false;
	}
}

/**
 * 刷新首页要从第一帧重播入场编排，所以把滚动位置按回顶部。
 * 这一步必须由持有 ScrollTrigger 的本模块做：ScrollTrigger 初始化时会记住
 * 加载时的滚动位置并在首帧后回灌，只 scrollTo(0,0) 会被它盖回去。
 */
function resetHeroScrollOnReload() {
	if (initialReloadHandled) return false;
	initialReloadHandled = true;
	const navigation = performance.getEntriesByType("navigation")[0] as
		| PerformanceNavigationTiming
		| undefined;
	if (navigation?.type !== "reload") return false;
	if (!isInitialDocumentPath(navigation.name)) return false;

	history.scrollRestoration = "manual";
	ScrollTrigger.clearScrollMemory("manual");
	window.scrollTo({ top: 0, left: 0, behavior: "instant" });
	return true;
}

type HeroRuntimeConfig = {
	mosaic: Omit<HeroMosaicConfig, "rows" | "columns" | "seed">;
	rain: {
		enabled?: boolean;
		intensity?: number;
		color?: string;
	};
};

type TileState = {
	element: HTMLElement;
	order: number;
	offsetX: number;
	offsetY: number;
	rotation: number;
	scale: number;
	blur: number;
};

type TileTransform = {
	x: number;
	y: number;
	rotation: number;
	scaleX: number;
	scaleY: number;
	blur: number;
};

function parseRuntimeConfig(hero: HTMLElement): HeroRuntimeConfig | null {
	try {
		return JSON.parse(hero.dataset.heroConfig ?? "") as HeroRuntimeConfig;
	} catch {
		return null;
	}
}

function readNumber(element: HTMLElement, key: string, fallback: number) {
	const value = Number.parseFloat(element.dataset[key] ?? "");
	return Number.isFinite(value) ? value : fallback;
}

function getTileStates(hero: HTMLElement): TileState[] {
	return Array.from(hero.querySelectorAll<HTMLElement>("[data-hero-tile]")).map(
		(element) => ({
			element,
			order: readNumber(element, "order", 0),
			offsetX: readNumber(element, "offsetX", 0),
			offsetY: readNumber(element, "offsetY", 0),
			rotation: readNumber(element, "rotation", 0),
			scale: readNumber(element, "scale", 1),
			blur: readNumber(element, "blur", 0),
		}),
	);
}

/** 固定布局会搬动 Hero，用文档时间轴接续首帧的 CSS 入场。 */
function keepCoverTextEntrance(cover: HTMLElement): () => void {
	const animations: Animation[] = [];
	for (const source of cover.getAnimations({ subtree: true })) {
		if (
			!(source instanceof CSSAnimation) ||
			source.animationName !== "home-hero-cover-text-in" ||
			!(source.effect instanceof KeyframeEffect)
		)
			continue;

		const animation = new Animation(
			new KeyframeEffect(source.effect),
			document.timeline,
		);
		animation.play();
		animation.startTime = source.startTime ?? document.timeline.currentTime;
		animations.push(animation);
	}
	cover.dataset.coverTextStarted = "";
	return () => {
		for (const animation of animations) animation.cancel();
		delete cover.dataset.coverTextStarted;
	};
}

export function mountHomeHero(): () => void {
	const hero = document.querySelector<HTMLElement>("[data-home-hero]");
	if (!hero || hero.dataset.heroMounted === "true") return () => undefined;

	const config = parseRuntimeConfig(hero);
	if (!config) return () => undefined;
	const resetAfterReload = resetHeroScrollOnReload();

	hero.dataset.heroMounted = "true";
	let disposed = false;
	// revert 既回收动画也恢复挂载前样式，断点切换会在同一批 DOM 上重新挂载。
	const animationContext = gsap.context(() => {}, hero);
	const abortController = new AbortController();
	// 角色气泡渲染在第二层之后（sticky 才能一路停到第二层底部），不在 hero 里
	const dialogueRoot = document.querySelector<HTMLElement>(
		"[data-hero-dialogue]",
	);
	const dialogueAnchor = dialogueRoot?.querySelector<HTMLElement>(
		"[data-dialogue-anchor]",
	);
	const dialogue = initHomeHeroDialogue(dialogueRoot);
	const rain = initHomeHeroRain(hero, config.rain);
	const reducedMotionQuery = window.matchMedia(
		"(prefers-reduced-motion: reduce)",
	);
	const mosaic = hero.querySelector<HTMLElement>("[data-hero-mosaic]");
	const mosaicTarget = hero.querySelector<HTMLElement>(
		"[data-hero-mosaic-target]",
	);
	const mosaicComplete = hero.querySelector<HTMLElement>(
		"[data-hero-mosaic-complete]",
	);
	const mosaicGrid = hero.querySelector<HTMLElement>("[data-hero-mosaic-grid]");
	const mosaicImage = mosaicComplete?.querySelector("img");
	const backdrop = hero.querySelector<HTMLElement>(".home-hero__backdrop");
	const guideRows = hero.querySelector<SVGSVGElement>(".home-guide__guide--h");
	const guideColumns = hero.querySelector<SVGSVGElement>(
		".home-guide__guide--v",
	);
	const guideColumnLines = Array.from(
		guideColumns?.querySelectorAll<SVGLineElement>("line") ?? [],
	);
	const introCards = Array.from(
		hero.querySelectorAll<HTMLElement>(".home-hero__intro-card"),
	);
	const photoOverlay = hero.querySelector<HTMLElement>(
		"[data-hero-photo-overlay]",
	);
	const photoAuthor = hero.querySelector<HTMLElement>(
		"[data-hero-photo-author]",
	);
	const photoFramePaths = Array.from(
		hero.querySelectorAll<SVGPathElement>("[data-hero-photo-frame] path"),
	);
	const cover = hero.querySelector<HTMLElement>("[data-hero-cover]");
	const stopCoverTextEntrance =
		cover && !reducedMotionQuery.matches ? keepCoverTextEntrance(cover) : null;
	const tiles = getTileStates(hero);
	let timeline: ReturnType<typeof gsap.timeline> | null = null;
	let scrollDriver: ReturnType<typeof gsap.to> | null = null;
	const mosaicGeometry = {
		heroWidth: 0,
		heroHeight: 0,
		width: 1,
		height: 1,
		photoW: 1,
		photoH: 1,
		guideW: 1,
		x: 0,
		y: 0,
		scale: 1,
	};

	/**
	 * 雨的激活条件原本只有下界（时间线过了 RAIN_ACTIVATE_TIME 就一直为真），
	 * 于是滚过首屏之后 canvas 的 rAF 仍在每帧整屏清屏重绘，白白和下方的
	 * 影像层抢主线程。这里补一个视口闸门：hero 离开视口即停，回来再恢复。
	 */
	let heroInView = true;
	let rainWanted = false;
	const syncRain = () => {
		rain.setActive(rainWanted && heroInView && !reducedMotionQuery.matches);
	};
	const heroVisibility = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) heroInView = entry.isIntersecting;
			syncRain();
		},
		// 留一点提前量，滚回首屏时雨已经在跑，不会看到空档
		{ rootMargin: "15% 0px" },
	);
	heroVisibility.observe(hero);

	const updateSceneState = (progress: number) => {
		if (disposed) return;
		const timelineTime = progress * (timeline?.duration() ?? 1);
		const rainActive = timelineTime >= RAIN_ACTIVATE_TIME;
		const dialogueVisible = timelineTime >= DIALOGUE_REVEAL_TIME;
		const greetingWanted = timelineTime >= GREETING_REVEAL_TIME;
		// 先摘掉问候再同步角色可见性：快速滚动时两个阈值会在同一帧一起跨过，
		// 若先把 scene 置 true，greeting 的 false→true 会被「角色不可见」挡掉，气泡就再也不冒了
		if (!greetingWanted) dialogue.setGreetingVisible(false);
		dialogue.setSceneVisible(dialogueVisible);
		if (greetingWanted) dialogue.setGreetingVisible(true);
		rainWanted = rainActive;
		syncRain();
	};

	// computed width / height 不受 transform 影响且保留小数；只在挂载和 refresh 时读布局。
	const measureMosaic = (): boolean => {
		if (!mosaic || !mosaicTarget) return false;
		const style = getComputedStyle(mosaic);
		const frameStyle = getComputedStyle(mosaicTarget);
		const heroWidth = hero.clientWidth;
		const heroHeight = hero.clientHeight;
		const width = Math.max(1, Number.parseFloat(style.width));
		const height = Math.max(1, Number.parseFloat(style.height));
		const bandHeight = Math.max(1, Number.parseFloat(frameStyle.height));
		const guideWidth = guideColumns
			? Number.parseFloat(getComputedStyle(guideColumns).width)
			: Number.NaN;
		// 按整组照片占用的高度缩放，叠图伸出的部分和倾角都必须留在画幅内。
		const stackBottom = Math.max(
			height,
			photoOverlay
				? photoOverlay.offsetTop + photoOverlay.offsetHeight
				: height,
		);
		const rotationPadding =
			width * Math.abs(Math.sin((PHOTO_ROTATION * Math.PI) / 180)) +
			(photoOverlay?.offsetWidth ?? 0) *
				Math.abs(Math.sin((PHOTO_OVERLAY_ROTATION * Math.PI) / 180));
		const guideW = Number.isFinite(guideWidth) ? guideWidth : heroWidth;
		const columnWidth = Number.isFinite(guideWidth)
			? guideWidth * PHOTO_WIDTH_RATIO
			: width;
		const scale = Math.min(
			1,
			columnWidth / width,
			(bandHeight * PHOTO_HEIGHT_RATIO) / (stackBottom + rotationPadding),
		);
		const photoW = width * scale;
		// 画框改为上下留白均分后，位置以布局偏移为准（transform 不参与），
		// 照片态的纵向落点仍按画框中心对齐舞台中心
		const center = mosaic.offsetTop + height / 2;
		const y = heroHeight / 2 - center - ((stackBottom - height) * scale) / 2;
		const x = (photoW - guideW) / 2;
		// 照片实际宽度回写成 CSS 变量，介绍面板靠它贴到照片右侧
		hero.style.setProperty("--home-hero-photo-w", `${Math.round(photoW)}px`);
		const hasChanged =
			heroWidth !== mosaicGeometry.heroWidth ||
			heroHeight !== mosaicGeometry.heroHeight ||
			width !== mosaicGeometry.width ||
			height !== mosaicGeometry.height ||
			x !== mosaicGeometry.x ||
			y !== mosaicGeometry.y ||
			scale !== mosaicGeometry.scale;
		Object.assign(mosaicGeometry, {
			heroWidth,
			heroHeight,
			width,
			height,
			photoW,
			photoH: height * scale,
			guideW,
			x,
			y,
			scale,
		});
		return hasChanged;
	};

	// 照片左下角相对「视口左下角静止位」的偏移：角色先在这里探出，
	// 再随滚动滑回 (0, 0)，之后由 sticky 带进第二层。
	// 照片左缘停在左虚线上，角点再按 SHIFT 往左下挪，贴住倾斜后的真实角落
	const getDialoguePhotoOffset = () => ({
		x:
			(mosaicGeometry.heroWidth - mosaicGeometry.guideW) / 2 +
			DIALOGUE_CORNER_SHIFT_X,
		y:
			-Math.max(0, (mosaicGeometry.heroHeight - mosaicGeometry.photoH) / 2) +
			DIALOGUE_CORNER_SHIFT_Y,
	});

	// 照片描边是 8 条从四角出发到边中点的笔画，d 按拼合框实测尺寸生成；
	// 减弱动效路径不会调用这里，SVG 保持无 d、不渲染
	const updatePhotoFrame = () => {
		if (!mosaic || photoFramePaths.length === 0) return;
		const rem =
			Number.parseFloat(getComputedStyle(document.documentElement).fontSize) ||
			16;
		const paths = createHeroPhotoFramePaths(
			mosaic.offsetWidth,
			mosaic.offsetHeight,
			PHOTO_FRAME_THICKNESS_REM * rem,
			PHOTO_FRAME_RADIUS_REM * rem,
		);
		photoFramePaths.forEach((path, index) => {
			path.setAttribute("d", paths[index] ?? "");
		});
	};

	const getTileEntranceTransform = (tile: TileState): TileTransform => {
		const horizontalRange = Math.max(
			mosaicGeometry.heroWidth * 0.29,
			mosaicGeometry.width * 0.48,
		);
		const verticalRange = Math.max(
			mosaicGeometry.heroHeight * 0.24,
			mosaicGeometry.height * 0.78,
		);
		const normalizedX = tile.offsetX / 75;
		const normalizedY = tile.offsetY / 57.5;
		const distance = Math.hypot(normalizedX, normalizedY);
		const minimumTravel = 0.52;
		const travelMultiplier =
			distance > 0 && distance < minimumTravel ? minimumTravel / distance : 1;
		const scale =
			0.66 + Math.min(0.16, Math.max(0, (tile.scale - 0.72) * 0.48));

		return {
			x: normalizedX * travelMultiplier * horizontalRange,
			y: normalizedY * travelMultiplier * verticalRange,
			rotation: tile.rotation * 0.12,
			scaleX: scale,
			scaleY: scale,
			blur: 13 + (tile.blur / 5) * 10,
		};
	};

	const getBaseScrollDistance = () =>
		getHeroPinEndDistance(
			config.mosaic.desktopScrollDistance,
			window.innerHeight,
			config.mosaic.desktopMinViewports,
		);

	const getDialogueEndProgress = () => {
		const duration = Math.max(0.001, timeline?.duration() ?? 1);
		return Math.min(1, DIALOGUE_REVEAL_END_TIME / duration);
	};

	const getDialogueTailDistance = () => {
		if (getDialogueEndProgress() >= 1) return 0;
		return Math.max(0, config.mosaic.desktopDialogueTailDistance);
	};

	const getCompressedScrollDistance = () =>
		getBaseScrollDistance() * getDialogueEndProgress() +
		getDialogueTailDistance();

	const mapScrollProgressToTimelineProgress = (scrollProgress: number) => {
		const progress = Math.min(1, Math.max(0, scrollProgress));
		const baseDistance = getBaseScrollDistance();
		const dialogueEndProgress = getDialogueEndProgress();
		const preservedDistance = baseDistance * dialogueEndProgress;
		const tailDistance = getDialogueTailDistance();
		const scrollDistance = progress * (preservedDistance + tailDistance);

		if (scrollDistance <= preservedDistance) {
			return Math.min(
				dialogueEndProgress,
				scrollDistance / Math.max(1, baseDistance),
			);
		}
		if (tailDistance <= 0) return 1;

		return Math.min(
			1,
			dialogueEndProgress +
				((scrollDistance - preservedDistance) / tailDistance) *
					(1 - dialogueEndProgress),
		);
	};

	const renderTimelineForScroll = (scrollProgress: number) => {
		const progress = mapScrollProgressToTimelineProgress(scrollProgress);
		timeline?.totalProgress(progress);
		updateSceneState(progress);
	};

	const refreshMosaicGeometry = () => {
		if (!timeline || !measureMosaic()) return;
		updatePhotoFrame();
		const progress = timeline.totalProgress();
		timeline.totalProgress(0, true);
		timeline.invalidate();
		timeline.totalProgress(progress, true);
	};

	const buildTimeline = () => {
		if (!mosaic || !mosaicComplete || !mosaicGrid || tiles.length === 0) return;

		measureMosaic();
		updatePhotoFrame();
		gsap.set(mosaic, {
			x: 0,
			y: 0,
			scale: 1,
			rotation: 0,
		});
		gsap.set(mosaicComplete, { autoAlpha: 0 });
		// 先记录 CSS 的 display，卸载时才能清掉延迟 fromTo 留下的内联起点。
		gsap.set(mosaicGrid, { display: "block" });
		if (dialogueAnchor) {
			const corner = getDialoguePhotoOffset();
			gsap.set(dialogueAnchor, {
				autoAlpha: 0,
				x: corner.x,
				y: corner.y,
				yPercent: 0,
			});
		}
		timeline = gsap.timeline({
			defaults: { ease: "none" },
			paused: true,
		});

		timeline.to({}, { duration: 1 });

		// 开篇交接：整幅荷塘先缩进下方拼合画框（两边都是 6×4 网格，缩完每片碎块
		// 正对一格照片），随后按照片碎片的入场次序一一交替——同格荷塘碎块 3D 飞离，
		// 照片碎片随即飞入。反向滚动即是碎块归位、荷塘重新铺满
		const pondPaintCards = cover
			? Array.from(
					cover.querySelectorAll<HTMLElement>("[data-hero-cover-shard]"),
				)
			: [];
		const pondPrintCards = cover
			? Array.from(
					cover.querySelectorAll<HTMLElement>("[data-hero-cover-card]"),
				)
			: [];
		const pondReady =
			pondPaintCards.length === tiles.length &&
			pondPrintCards.length === tiles.length;
		if (cover) {
			// 收段终点取拼合画框的布局盒：frame 在 visual 中 flex 居中，
			// offset 即相对 hero；画框中心与封面中心之差就是要平移的距离
			timeline.fromTo(
				cover,
				{ x: 0, y: 0, scaleX: 1, scaleY: 1 },
				{
					x: () =>
						mosaic.offsetLeft + mosaic.offsetWidth / 2 - hero.clientWidth / 2,
					y: () =>
						mosaic.offsetTop + mosaic.offsetHeight / 2 - hero.clientHeight / 2,
					scaleX: () =>
						Math.max(0.02, mosaic.offsetWidth / Math.max(1, hero.clientWidth)),
					scaleY: () =>
						Math.max(
							0.02,
							mosaic.offsetHeight / Math.max(1, hero.clientHeight),
						),
					duration: COVER_SHRINK_END,
					ease: "power2.inOut",
					immediateRender: false,
				},
				0,
			);
			const lifeLayers = [
				cover.querySelector<HTMLElement>(".home-hero__cover-water"),
				cover.querySelector<HTMLElement>(".home-hero__cover-objects"),
				cover.querySelector<HTMLElement>(".home-hero__cover-air"),
			].filter((layer): layer is HTMLElement => Boolean(layer));
			if (lifeLayers.length > 0) {
				timeline.fromTo(
					lifeLayers,
					{ opacity: 1 },
					{ opacity: 0, duration: COVER_LIFE_FADE_DURATION, ease: "none" },
					COVER_LIFE_FADE_TIME,
				);
			}
			const coverPaper = cover.querySelector<HTMLElement>(
				".home-hero__cover-paper",
			);
			if (coverPaper) {
				timeline.fromTo(
					coverPaper,
					{ opacity: 1 },
					{ opacity: 0, duration: COVER_PAPER_FADE_DURATION, ease: "none" },
					COVER_PAPER_FADE_TIME,
				);
			}
		}
		if (cover && pondReady) {
			// 碎块出发方向：以荷塘中心为原点，每片朝自己所在的方位飞离
			const coverRect = cover.getBoundingClientRect();
			const centerX = coverRect.left + coverRect.width / 2;
			const centerY = coverRect.top + coverRect.height / 2;
			for (let index = 0; index < tiles.length; index += 1) {
				const tile = tiles[index];
				const paintCard = pondPaintCards[index];
				const printCard = pondPrintCards[index];
				const rect = paintCard.getBoundingClientRect();
				const px = rect.left + rect.width / 2 - centerX;
				const py = rect.top + rect.height / 2 - centerY;
				const len = Math.hypot(px, py);
				// 正中那片没有方向，按索引取确定角度，免得除零
				const angle =
					len > 1 ? Math.atan2(py, px) : (index / tiles.length) * Math.PI * 2;
				const launch = 70 + Math.random() * 190;
				timeline.fromTo(
					[paintCard, printCard],
					{
						x: 0,
						y: 0,
						z: 0,
						rotationX: 0,
						rotationY: 0,
						rotation: 0,
						scale: 1,
						opacity: 1,
					},
					{
						x: Math.cos(angle) * launch + (Math.random() - 0.5) * 80,
						y:
							Math.sin(angle) * (50 + Math.random() * 120) +
							30 +
							Math.random() * 80,
						z: -(60 + Math.random() * 420),
						rotationX: (Math.random() - 0.5) * 130,
						rotationY: (Math.random() - 0.5) * 110,
						rotation: (Math.random() - 0.5) * 55,
						scale: 0.82 + Math.random() * 0.14,
						opacity: 0,
						duration: POND_EXIT_DURATION,
						ease: "power2.in",
						immediateRender: false,
					},
					COVER_SHRINK_END + tile.order * 0.02 - POND_EXIT_LEAD,
				);
			}
			// 最后一块离场后整层收掉（涟漪/活物的 rAF 靠 inline opacity 停绘）
			timeline.fromTo(
				cover,
				{ autoAlpha: 1 },
				{ autoAlpha: 0, duration: 0.001, ease: "none", immediateRender: false },
				COVER_SHRINK_END +
					(tiles.length - 1) * 0.02 -
					POND_EXIT_LEAD +
					POND_EXIT_DURATION,
			);
		} else if (cover) {
			// 两侧格数对不上（改了配置没同步封面）时不做逐格换片，缩完直接交棒
			timeline.fromTo(
				cover,
				{ autoAlpha: 1 },
				{ autoAlpha: 0, duration: 0.02, ease: "none", immediateRender: false },
				COVER_SHRINK_END,
			);
		}

		// 照片碎片在收段结束后才开始聚拢：先看荷塘缩小落位，再逐格换片
		for (const tile of tiles) {
			const start = COVER_SHRINK_END + tile.order * 0.02;
			timeline.fromTo(
				tile.element,
				{
					x: () => getTileEntranceTransform(tile).x,
					y: () => getTileEntranceTransform(tile).y,
					rotation: () => getTileEntranceTransform(tile).rotation,
					scaleX: () => getTileEntranceTransform(tile).scaleX,
					scaleY: () => getTileEntranceTransform(tile).scaleY,
					filter: () => `blur(${getTileEntranceTransform(tile).blur}px)`,
					autoAlpha: 0,
				},
				{
					x: 0,
					y: 0,
					rotation: 0,
					scaleX: 1,
					scaleY: 1,
					filter: "blur(0px)",
					autoAlpha: 1,
					duration: 0.09,
					ease: "power3.inOut",
					immediateRender: false,
				},
				start,
			);
		}

		timeline.fromTo(
			mosaicComplete,
			{ autoAlpha: 0 },
			{ autoAlpha: 1, duration: 0.03, ease: "none" },
			0.72,
		);
		// 整图与碎片完全对齐后隐藏碎片 DOM，避免 24 个合成层随整图缩放继续绘制。
		timeline.fromTo(
			mosaicGrid,
			{ display: "block" },
			{ display: "none", duration: 0, immediateRender: false },
			0.75,
		);

		if (dialogueAnchor) {
			// 角色先在照片左下角探出，再随滚动滑到视口左下角，
			// 之后由 sticky 带着一路停到第二层左下角
			timeline.fromTo(
				dialogueAnchor,
				{
					autoAlpha: 0,
					x: () => getDialoguePhotoOffset().x,
					y: () => getDialoguePhotoOffset().y + DIALOGUE_REVEAL_LIFT,
				},
				{
					autoAlpha: 1,
					x: () => getDialoguePhotoOffset().x,
					y: () => getDialoguePhotoOffset().y,
					duration: DIALOGUE_REVEAL_DURATION,
					ease: "power3.out",
				},
				DIALOGUE_REVEAL_TIME,
			);
			timeline.fromTo(
				dialogueAnchor,
				{
					x: () => getDialoguePhotoOffset().x,
					y: () => getDialoguePhotoOffset().y,
				},
				{
					x: 0,
					y: 0,
					duration: Math.max(
						0.001,
						DIALOGUE_SLIDE_END - DIALOGUE_REVEAL_END_TIME,
					),
					ease: "power1.inOut",
				},
				DIALOGUE_REVEAL_END_TIME,
			);
		}

		// 导引线铺满后整图不再铺满画幅：上移居中并左移到左虚线处、收成照片尺寸；
		// 立体阴影由 CSS 落在整图上，右腾出的列给介绍面板
		timeline.fromTo(
			mosaic,
			{ x: 0, y: 0, scale: 1 },
			{
				x: () => mosaicGeometry.x,
				y: () => mosaicGeometry.y,
				scale: () => mosaicGeometry.scale,
				duration: PHOTO_SETTLE_DURATION,
				ease: "power3.inOut",
			},
			PHOTO_SETTLE_TIME,
		);
		// 倾斜与平移同帧起步、但走得更长：平移全程都在转，落位后再收一段才停，
		// 角度不会在平移起点一把到位
		timeline.fromTo(
			mosaic,
			{ rotation: 0 },
			{
				rotation: PHOTO_ROTATION,
				duration: PHOTO_SETTLE_DURATION + PHOTO_ROTATION_TAIL,
				ease: "power1.inOut",
			},
			PHOTO_SETTLE_TIME,
		);
		if (photoFramePaths.length) {
			// 拼合一完成（碎片隐藏、导引线同段铺开时）边框就从四角沿四边向中点蔓延，
			// 不等照片落位；描边在拼合框内，之后跟着照片一起左移倾斜。
			// 1000 与 pathLength 对齐：px 补间会被取整，用 1 会退化成 1/0 跳变
			timeline.fromTo(
				photoFramePaths,
				{ strokeDashoffset: 1000 },
				{
					strokeDashoffset: 0,
					duration: GUIDE_REVEAL_DURATION,
					ease: "power2.inOut",
				},
				GUIDE_REVEAL_TIME,
			);
		}
		if (introCards.length) {
			// 三张介绍卡初始绕右下角竖立，照片落位后顶部往左倒下归位、错峰分层
			timeline.fromTo(
				introCards,
				{ autoAlpha: 0, rotate: 90 },
				{
					autoAlpha: 1,
					rotate: 0,
					duration: 0.16,
					ease: "power2.out",
					stagger: 0.05,
				},
				INTRO_REVEAL_TIME,
			);
		}
		if (photoAuthor) {
			// 主图作者标牌随介绍卡同拍淡入，此时照片已缩到落位比例
			timeline.fromTo(
				photoAuthor,
				{ autoAlpha: 0 },
				{ autoAlpha: 1, duration: 0.1, ease: "power1.out" },
				INTRO_REVEAL_TIME,
			);
		}
		if (photoOverlay) {
			// 叠加图与介绍卡同拍：从照片下缘外滑入、带自己的倾角叠上去。
			// 它在拼合框内，会跟着照片一起缩放平移，像随手压在上面的第二张
			timeline.fromTo(
				photoOverlay,
				{
					autoAlpha: 0,
					y: () => mosaicGeometry.height * PHOTO_OVERLAY_SLIDE_IN,
					rotation: 0,
				},
				{
					autoAlpha: 1,
					y: 0,
					rotation: PHOTO_OVERLAY_ROTATION,
					duration: 0.16,
					ease: "power3.out",
				},
				INTRO_REVEAL_TIME,
			);
		}
		if (backdrop && guideRows && guideColumns) {
			// 纯色底淡入遮掉缝线，与导引线由中点铺开同一段进行
			timeline.fromTo(
				backdrop,
				{ opacity: 0 },
				{
					opacity: 1,
					duration: GUIDE_REVEAL_DURATION,
					ease: "power2.inOut",
				},
				GUIDE_REVEAL_TIME,
			);
			timeline.fromTo(
				guideRows,
				{ clipPath: "inset(-5px 50% -5px 50%)" },
				{
					clipPath: "inset(-5px 0% -5px 0%)",
					duration: GUIDE_REVEAL_DURATION,
					ease: "power2.inOut",
				},
				GUIDE_REVEAL_TIME,
			);
			timeline.fromTo(
				guideColumns,
				{ clipPath: "inset(50% -5px 50% -5px)" },
				{
					clipPath: "inset(0% -5px 0% -5px)",
					duration: GUIDE_REVEAL_DURATION,
					ease: "power2.inOut",
				},
				GUIDE_REVEAL_TIME + GUIDE_VERTICAL_DELAY,
			);
			// 竖线视差：只让虚线整体往下流，线两端不动、且只走整数个周期，
			// 既保住与第二层竖线在交接处的相位，也不会看着像线被拉断
			timeline.fromTo(
				guideColumnLines,
				{ strokeDashoffset: 13 },
				{
					strokeDashoffset: 13 + GUIDE_DASH_FLOW,
					duration: GUIDE_REVEAL_DURATION + PHOTO_SETTLE_DURATION,
					ease: "power2.inOut",
				},
				GUIDE_REVEAL_TIME,
			);
		}

		timeline.to(
			{},
			{ duration: Math.max(0, config.mosaic.interactionHold) },
			INTERACTION_HOLD_START,
		);

		const scrollState = { progress: 0 };
		scrollDriver = gsap.to(scrollState, {
			progress: 1,
			duration: 1,
			ease: "none",
			paused: true,
			onUpdate: () => renderTimelineForScroll(scrollState.progress),
		});

		const heroScrollTrigger = ScrollTrigger.create({
			id: "home-hero-two-layer",
			trigger: hero,
			start: "top top",
			end: () => `+=${getCompressedScrollDistance()}`,
			pin: hero,
			pinSpacing: true,
			scrub: config.mosaic.scrub,
			anticipatePin: 1,
			animation: scrollDriver,
			invalidateOnRefresh: true,
			onRefresh: (self) => {
				// refreshInit 时 pin 可能还锁着旧宽度，必须等 pin 恢复新布局后再测量。
				animationContext.add(refreshMosaicGeometry);
				self.update();
				renderTimelineForScroll(scrollDriver?.progress() ?? self.progress);
			},
			onUpdate: (self) => {
				if (!scrollDriver) renderTimelineForScroll(self.progress);
			},
		});

		renderTimelineForScroll(heroScrollTrigger.progress);
		// 影像层要等 await import("gsap") 之后才建 pin，比这里晚若干微任务。
		// 立刻 refresh 会按「还没有影像层 .pin-spacer」的文档高度算 pin 起止点，
		// 攒到下一帧统一 refresh，那时各层的 pin 都已插好。
		requestScrollTriggerRefresh(ScrollTrigger);
	};

	animationContext.add(() => {
		if (reducedMotionQuery.matches) {
			dialogue.setSceneVisible(true);
			dialogue.setGreetingVisible(true);
			// 减弱动效也铺画卷，只是不起涟漪（initHeroWater 内部判断）
			if (cover) initHeroWater(cover, abortController.signal);
		} else {
			buildTimeline();
			// 慢速图片先建立 pin，图片撑出自然高度后再统一刷新几何。
			for (const image of [mosaicImage, photoOverlay?.querySelector("img")]) {
				if (!image || image.complete) continue;
				image.addEventListener(
					"load",
					() => requestScrollTriggerRefresh(ScrollTrigger),
					{ once: true, signal: abortController.signal },
				);
			}
			// 荷塘活物挂到 pin 建好之后：canvas 尺寸量的是 untransformed 的封面盒
			if (cover) initHeroWater(cover, abortController.signal);
		}
	});

	// 复位要等 pin 与时间线都建好之后的那一帧，且必须可被卸载取消：
	// 快速离开首页时这一帧若还跑着，会在新页面上 scrollTo(0,0) 并改全局恢复模式。
	let reloadResetFrame = 0;
	if (resetAfterReload) {
		reloadResetFrame = requestAnimationFrame(() => {
			reloadResetFrame = 0;
			if (disposed) return;
			// 全局 scroll-behavior: smooth，复位必须显式 instant，否则会被平滑滚动拖在中途
			window.scrollTo({ top: 0, left: 0, behavior: "instant" });
			timeline?.progress(0);
			scrollDriver?.progress(0);
			updateSceneState(0);
			requestScrollTriggerRefresh(ScrollTrigger);
			history.scrollRestoration = "auto";
		});
	}

	return () => {
		if (disposed) return;
		disposed = true;
		if (reloadResetFrame) cancelAnimationFrame(reloadResetFrame);
		heroVisibility.disconnect();
		rain.destroy();
		dialogue.destroy();
		stopCoverTextEntrance?.();
		abortController.abort();
		animationContext.revert();
		scrollDriver = null;
		timeline = null;
		delete hero.dataset.heroMounted;
	};
}
