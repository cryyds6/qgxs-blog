/**
 * Tab / 筛选器「滑动指示器」共享工具
 *
 * 收敛原先散落在友链页、相册页、赞助页的重复样板代码
 * （updateIndicator + document 级事件委托 + astro:page-load 重初始化）。
 *
 * 生命周期（兼容 Swup）：
 * - 页面级监听器（click / resize / window 事件）统一挂在同一个 AbortController 上；
 * - astro:before-swap 时全部 abort 移除，避免跨页残留与重复绑定；
 * - astro:page-load 或模块重新执行时重建监听并重新定位指示器、重跑页面初始化回调。
 *
 * 注册数据存放在 globalThis 上按 id 去重，脚本重复执行只会覆盖旧配置，不会叠加。
 */

export type IndicatorMode = "x" | "box";
export type IndicatorMetric = "rect" | "offset";

export interface TabIndicatorConfig {
	/** 唯一标识；同 id 重复注册会覆盖旧配置 */
	id: string;
	/** tablist 容器选择器，如 "[data-friend-filter]" */
	containerSelector: string;
	/** 容器内 tab 按钮选择器，如 ".friend-tab-btn" */
	tabSelector: string;
	/** 容器内指示器元素选择器，如 ".friend-tab-indicator" */
	indicatorSelector: string;
	/** "x" 只设置 left/width（上下由 CSS 固定）；"box" 设置 left/top/width/height。默认 "x" */
	mode?: IndicatorMode;
	/** "rect" 用 getBoundingClientRect 量取；"offset" 用相对定位父级的 offset* 量取。默认 "rect" */
	metric?: IndicatorMetric;
	/** 查找当前激活 tab（默认取 [aria-selected="true"] / [aria-pressed="true"]，否则第一个 tab） */
	findActive?: (container: HTMLElement) => HTMLElement | null;
	/** tab 被点击后、指示器定位前调用，用于页面自身的激活类名 / 面板 / 筛选切换 */
	onActivate?: (tab: HTMLElement, container: HTMLElement) => void;
}

interface ClickBinding {
	selector: string;
	handler: (el: HTMLElement, event: MouseEvent) => void;
}

interface WindowBinding {
	type: string;
	handler: (event: Event) => void;
}

interface Runtime {
	indicators: Map<string, TabIndicatorConfig>;
	clicks: Map<string, ClickBinding>;
	windows: Map<string, WindowBinding>;
	setups: Map<string, () => void>;
	controller: AbortController | null;
	lifecycleBound: boolean;
}

const RUNTIME_KEY = "__tabIndicatorRuntime";

function getRuntime(): Runtime {
	const holder = globalThis as unknown as Record<string, Runtime | undefined>;
	let rt = holder[RUNTIME_KEY];
	if (!rt) {
		rt = {
			indicators: new Map(),
			clicks: new Map(),
			windows: new Map(),
			setups: new Map(),
			controller: null,
			lifecycleBound: false,
		};
		holder[RUNTIME_KEY] = rt;
	}
	return rt;
}

function defaultFindActive(container: HTMLElement): HTMLElement | null {
	return container.querySelector<HTMLElement>(
		'[aria-selected="true"], [aria-pressed="true"]',
	);
}

/** 按配置将指示器移动到指定 tab 上（与三页原有 updateIndicator 行为等价） */
export function positionIndicator(
	config: TabIndicatorConfig,
	container: HTMLElement,
	tab: HTMLElement,
): void {
	const indicator = container.querySelector<HTMLElement>(
		config.indicatorSelector,
	);
	if (!indicator) return;
	const mode = config.mode ?? "x";
	if ((config.metric ?? "rect") === "offset") {
		indicator.style.left = `${tab.offsetLeft}px`;
		indicator.style.width = `${tab.offsetWidth}px`;
		if (mode === "box") {
			indicator.style.top = `${tab.offsetTop}px`;
			indicator.style.height = `${tab.offsetHeight}px`;
		}
	} else {
		const containerRect = container.getBoundingClientRect();
		const tabRect = tab.getBoundingClientRect();
		indicator.style.left = `${tabRect.left - containerRect.left}px`;
		indicator.style.width = `${tabRect.width}px`;
		if (mode === "box") {
			indicator.style.top = `${tabRect.top - containerRect.top}px`;
			indicator.style.height = `${tabRect.height}px`;
		}
	}
	indicator.style.opacity = "1";
}

function refreshOne(config: TabIndicatorConfig): void {
	const findActive = config.findActive ?? defaultFindActive;
	document
		.querySelectorAll<HTMLElement>(config.containerSelector)
		.forEach((container) => {
			const active =
				findActive(container) ??
				container.querySelector<HTMLElement>(config.tabSelector);
			if (active) positionIndicator(config, container, active);
		});
}

function refreshAll(rt: Runtime): void {
	rt.indicators.forEach(refreshOne);
}

function teardown(rt: Runtime): void {
	rt.controller?.abort();
	rt.controller = null;
}

/** 重建当前页面的所有监听器并初始化指示器（可安全重复调用，旧的总会被移除） */
function setupPage(rt: Runtime): void {
	teardown(rt);
	const controller = new AbortController();
	const signal = controller.signal;
	rt.controller = controller;

	document.addEventListener(
		"click",
		(event) => {
			const target = event.target;
			if (!(target instanceof Element)) return;
			rt.clicks.forEach((binding) => {
				const el = target.closest<HTMLElement>(binding.selector);
				if (el) binding.handler(el, event);
			});
		},
		{ signal },
	);

	window.addEventListener(
		"resize",
		() => {
			refreshAll(rt);
		},
		{ signal },
	);

	rt.windows.forEach((binding) => {
		window.addEventListener(binding.type, binding.handler, { signal });
	});

	// 页面自身初始化回调（渲染分页、按 hash 恢复状态等），随后定位指示器
	rt.setups.forEach((fn) => {
		fn();
	});
	refreshAll(rt);
	// 布局稳定后再补一次定位（等价于原相册/赞助页的 requestAnimationFrame 初始化）
	requestAnimationFrame(() => refreshAll(rt));
}

/** Swup 生命周期：只绑定一次；离开页面移除页面级监听，页面加载后重建 */
function ensureLifecycle(rt: Runtime): void {
	if (rt.lifecycleBound) return;
	rt.lifecycleBound = true;
	document.addEventListener("astro:before-swap", () => teardown(rt));
	document.addEventListener("astro:page-load", () => setupPage(rt));
}

function useRuntime(): Runtime {
	const rt = getRuntime();
	ensureLifecycle(rt);
	if (document.readyState !== "loading" && !rt.controller) setupPage(rt);
	return rt;
}

/**
 * 注册一个滑动指示器行为：点击（含 Enter/Space 键盘触发的原生 click）
 * 先执行 onActivate，再把指示器移动到被点击的 tab。
 */
export function registerTabIndicator(config: TabIndicatorConfig): void {
	const rt = useRuntime();
	rt.indicators.set(config.id, config);
	rt.clicks.set(`indicator:${config.id}`, {
		selector: `${config.containerSelector} ${config.tabSelector}`,
		handler: (tab) => {
			const container = tab.closest<HTMLElement>(config.containerSelector);
			if (!container) return;
			config.onActivate?.(tab, container);
			positionIndicator(config, container, tab);
		},
	});
}

/** 非点击方式切换激活 tab 后，重新定位指示器（如按 hash 恢复 tab） */
export function refreshTabIndicator(id?: string): void {
	const rt = getRuntime();
	if (id) {
		const config = rt.indicators.get(id);
		if (config) refreshOne(config);
	} else {
		refreshAll(rt);
	}
}

/** 注册一个 document 级委托点击（同 id 覆盖；随页面切换自动移除/重建） */
export function bindDelegatedClick(
	id: string,
	selector: string,
	handler: (el: HTMLElement, event: MouseEvent) => void,
): void {
	const rt = useRuntime();
	rt.clicks.set(id, { selector, handler });
}

/** 注册 window 事件（如 hashchange），随页面切换自动移除/重建 */
export function bindWindowEvent(
	id: string,
	type: string,
	handler: (event: Event) => void,
): void {
	const rt = useRuntime();
	rt.windows.set(id, { type, handler });
}

/** 注册页面初始化回调，首次加载与每次 astro:page-load 都会在监听重建后执行 */
export function onPageSetup(id: string, fn: () => void): void {
	const rt = useRuntime();
	rt.setups.set(id, fn);
}
