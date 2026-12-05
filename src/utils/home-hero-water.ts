/**
 * 封面水墨荷塘层：画卷本体是真实手绘水墨素材（public/hero-cover/pond.webp），
 * 这一层只负责让它“活”起来：
 * - 游鱼两尾（金锦鲤 + 红白锦鲤）：金鲤自左上角、红白鲤自右下角入场，
 *   在题字下方汇聚同游片刻后散开，此后在全幅荷塘上下四方漫游；
 *   随机目标 + 平滑转向，转向角速度驱动侧倾压扁、摆尾提速与身体扭摆，
 *   巡游速度按呼吸节奏忽快忽慢；水深层差用尺度起伏表达
 * - 蜻蜓一只：弹簧-阻尼悬停动力学（窜飞起步、到点回摆都是自然运动），
 *   高度用大小/纵向压扁表达；画在独立飞行层，荷叶挡不住它
 * - 指下涟漪会惊动近处活物：鱼掉头急游，蜻蜓弹射换位
 * - 鼠标涟漪：细笔断续弧 + 湿边 + 中心墨点；空闲时自动落雨点
 * - 前景遮挡层：把画卷里的荷叶/荷花/湖石按墨色浓淡抬到鱼与涟漪之上，
 *   鱼从叶下游过时被自然挡住，不会“飘”在荷叶表面
 * 活物精灵由 home-hero-ink-creatures 加载（白纸键控 → 透明精灵）。
 * 生命周期跟 hero 挂载闸门（abort signal）；封面淡出后停绘。
 */

import {
	buildCreatureSprites,
	type CreatureSprites,
	drawSprite,
} from "@/utils/home-hero-ink-creatures";

type Segment = { start: number; len: number };

type Ripple = {
	x: number;
	y: number;
	born: number;
	strength: number;
	rings: Segment[][];
};

type Fish = {
	x: number;
	y: number;
	angle: number;
	speed: number;
	targetX: number;
	targetY: number;
	nextTargetAt: number;
	tailPhase: number;
	/** 摆尾相位：按当前频率逐帧积分推进，转弯时频率变化不会造成相位跳变 */
	wagPhase: number;
	kind: "koi" | "koi2";
	/** 转向角速度（rad/s）：驱动侧倾压扁、摆尾频率 */
	turnRate: number;
	/** 水深层差相位：缓慢起伏的“第三维”，近大远小 */
	depthPhase: number;
	/** 巡游节奏相位：速度随呼吸起伏 */
	cruisePhase: number;
	/** 受惊后到此刻为止加速逃离 */
	fleeUntil: number;
	/** 入场汇聚点（比例坐标）：两尾鱼从对角游向画心 */
	meetFx: number;
	meetFy: number;
	/** 入场冲刺倍率：让两尾鱼大致同时抵达中央 */
	introBoost: number;
	/** 已抵达汇聚点，绕点缓游等同伴 */
	met: boolean;
	/** 入场结束，转入全幅漫游 */
	entered: boolean;
};

type Dragonfly = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	hoverX: number;
	hoverY: number;
	nextMoveAt: number;
	jitterSeed: number;
	/** 振翅高度的呼吸相位 */
	altPhase: number;
};

const RIPPLE_LIFE = 2200;
const MOVE_SPAWN_GAP = 120;
const MOVE_SPAWN_DIST = 14;
const IDLE_DROP_MIN = 2600;
const IDLE_DROP_MAX = 5200;

const INK = "30, 32, 36";

function createRand(seed: number): () => number {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = Math.imul(s ^ (s >>> 15), 1 | s);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** 游鱼：素材头朝左，基准偏转 PI 对齐游动方向；扭摆、侧倾、层差都在贴图时叠上去 */
function drawFish(
	ctx: CanvasRenderingContext2D,
	fish: Fish,
	sprites: CreatureSprites,
	now: number,
): void {
	const sprite = fish.kind === "koi" ? sprites.koi : sprites.koi2;
	// 摆尾相位由 updateCreatures 逐帧积分（频率随转向角速度变化时相位保持连续）
	const wag = Math.sin(fish.wagPhase + fish.tailPhase);
	// 身体在水里的扭摆：小角度斜切，加上摆尾侧倾，不再是整体一张平移
	const skew = wag * 0.045;
	const angle = fish.angle + Math.PI + wag * 0.06;
	// 转向侧倾：转身瞬间沿身体轴压扁，像鱼侧身划过水面
	const bank = Math.max(-0.55, Math.min(0.55, fish.turnRate * 0.18));
	const squash = 1 - Math.abs(bank) * 0.5;
	// 水深层差：缓慢起伏的第三维，近处大、远处小
	const depth = 0.9 + 0.16 * Math.sin(now * 0.0005 + fish.depthPhase);
	drawSprite(ctx, sprite, fish.x, fish.y, angle, depth, depth * squash, skew);
}

/** 蜻蜓：素材头朝上（基准 -PI/2）；航向倾、振翅高度、俯仰都在贴图时表达 */
function drawDragonfly(
	ctx: CanvasRenderingContext2D,
	fly: Dragonfly,
	sprites: CreatureSprites,
	now: number,
): void {
	// 头部随航向偏：横向速度越大倾得越多，像真的在转向
	const tilt =
		Math.sin(now / 900 + fly.jitterSeed) * 0.2 +
		Math.max(-0.3, Math.min(0.3, fly.vx * 0.0004));
	// 振翅高度：用大小表达离纸面的高低，俯仰用纵向压扁呼吸
	const alt = 1 + 0.06 * Math.sin(now * 0.0016 + fly.altPhase);
	const pitch = 1 + 0.05 * Math.cos(now * 0.0016 + fly.altPhase);
	drawSprite(
		ctx,
		sprites.fly,
		fly.x,
		fly.y,
		-Math.PI / 2 + tilt,
		alt,
		alt * pitch,
	);
}

const OBJECT_PAPER_L = 233;
const OBJECT_INK_L = 118;

/** 从画卷提取前景层：墨越浓越不透明，纸底与淡渍全透明；鱼因此能沉到荷叶之下 */
async function buildObjectLayer(): Promise<HTMLCanvasElement> {
	const img = new Image();
	img.src = `${import.meta.env.BASE_URL}hero-cover/pond.webp`;
	await img.decode();
	const canvas = document.createElement("canvas");
	canvas.width = img.naturalWidth;
	canvas.height = img.naturalHeight;
	const ctx = canvas.getContext("2d", { willReadFrequently: true });
	if (!ctx) throw new Error("2d context unavailable");
	ctx.drawImage(img, 0, 0);
	const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
	const data = image.data;
	for (let i = 0; i < data.length; i += 4) {
		const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
		let alpha = (OBJECT_PAPER_L - luma) / (OBJECT_PAPER_L - OBJECT_INK_L);
		alpha = Math.min(1, Math.max(0, alpha));
		// 纸纹与做旧渍低于这个浓度就不参与遮挡，免得全屏蒙一层薄纱
		alpha = alpha < 0.12 ? 0 : (alpha - 0.12) / 0.88;
		data[i + 3] = Math.round(alpha * 255);
	}
	ctx.putImageData(image, 0, 0);
	return canvas;
}

export function initHeroWater(cover: HTMLElement, signal: AbortSignal): void {
	const waterCanvas = cover.querySelector<HTMLCanvasElement>(
		".home-hero__cover-water",
	);
	if (!waterCanvas) return;
	const ctx = waterCanvas.getContext("2d");
	if (!ctx) return;
	const objectsCanvas = cover.querySelector<HTMLCanvasElement>(
		".home-hero__cover-objects",
	);
	const objectsCtx = objectsCanvas?.getContext("2d") ?? null;
	// 飞行层：蜻蜓画在这里，永远压在遮挡层之上
	const airCanvas = cover.querySelector<HTMLCanvasElement>(
		".home-hero__cover-air",
	);
	const airCtx = airCanvas?.getContext("2d") ?? null;

	let width = 0;
	let height = 0;
	let dpr = 1;
	let objectLayer: HTMLCanvasElement | null = null;

	// 遮挡层与卡面切片用同一映射：画卷被拉伸铺满整张封面（不是 cover 裁切），
	// 所以遮挡蒙版也按整幅拉伸绘制，叶缘与鱼的重合才严丝合缝
	const drawObjects = () => {
		if (!objectsCanvas || !objectsCtx || !objectLayer) return;
		objectsCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
		objectsCtx.clearRect(0, 0, width, height);
		objectsCtx.drawImage(objectLayer, 0, 0, width, height);
	};

	const resize = () => {
		dpr = Math.min(window.devicePixelRatio || 1, 1.5);
		width = cover.clientWidth;
		height = cover.clientHeight;
		waterCanvas.width = Math.max(1, Math.round(width * dpr));
		waterCanvas.height = Math.max(1, Math.round(height * dpr));
		if (objectsCanvas) {
			objectsCanvas.width = waterCanvas.width;
			objectsCanvas.height = waterCanvas.height;
		}
		if (airCanvas) {
			airCanvas.width = waterCanvas.width;
			airCanvas.height = waterCanvas.height;
		}
		drawObjects();
	};
	resize();
	const observer = new ResizeObserver(resize);
	observer.observe(cover);
	signal.addEventListener("abort", () => observer.disconnect(), { once: true });

	// 减弱动效：画卷照常铺开，活物与涟漪都不动
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

	buildObjectLayer()
		.then((layer) => {
			if (signal.aborted) return;
			objectLayer = layer;
			drawObjects();
		})
		.catch(() => {
			// 遮挡层构建失败：鱼与涟漪退化为整幅浮层，画卷不受影响
		});

	const ripples: Ripple[] = [];
	const pointer = { x: 0, y: 0, active: false };
	let lastX = 0;
	let lastY = 0;
	let lastSpawnAt = 0;

	const makeRings = (): Segment[][] => {
		const rand = createRand(Math.floor(Math.random() * 0xffffffff));
		return [0, 1].map(() => {
			const count = 4 + Math.floor(rand() * 3);
			const segs: Segment[] = [];
			let angle = rand() * Math.PI * 2;
			for (let i = 0; i < count; i++) {
				const len = 0.4 + rand() * 0.9;
				segs.push({ start: angle, len });
				angle += len + 0.3 + rand() * 0.55;
			}
			return segs;
		});
	};

	const spawn = (x: number, y: number, strength: number) => {
		ripples.push({
			x,
			y,
			born: performance.now(),
			strength,
			rings: makeRings(),
		});
		if (ripples.length > 40) ripples.shift();
	};
	const localPoint = (event: PointerEvent) => {
		const rect = cover.getBoundingClientRect();
		return { x: event.clientX - rect.left, y: event.clientY - rect.top };
	};

	const onMove = (event: PointerEvent) => {
		const { x, y } = localPoint(event);
		pointer.x = x;
		pointer.y = y;
		pointer.active = true;
		const now = performance.now();
		const moved = Math.hypot(x - lastX, y - lastY);
		if (now - lastSpawnAt > MOVE_SPAWN_GAP && moved > MOVE_SPAWN_DIST) {
			spawn(x, y, Math.min(1, 0.35 + moved / 90));
			startleCreatures(x, y);
			lastSpawnAt = now;
		}
		lastX = x;
		lastY = y;
	};
	const onDown = (event: PointerEvent) => {
		const { x, y } = localPoint(event);
		spawn(x, y, 1);
		startleCreatures(x, y);
	};
	const onLeave = () => {
		pointer.active = false;
	};
	cover.addEventListener("pointermove", onMove, { signal });
	cover.addEventListener("pointerdown", onDown, { signal });
	cover.addEventListener("pointerleave", onLeave, { signal });

	let nextIdleDrop = performance.now() + IDLE_DROP_MIN;

	// —— 活物 ——
	// 入场编排：金鲤自左上、红白鲤自右下，游向题字下方的画心汇聚，
	// 绕点同游片刻后散场，转入全幅漫游（不再固定在下半塘）。
	const meetA = { x: width * 0.47, y: height * 0.58 };
	const meetB = { x: width * 0.53, y: height * 0.52 };
	const fishes: Fish[] = [
		{
			x: -width * 0.06,
			y: height * 0.1,
			angle: Math.atan2(meetA.y - height * 0.1, meetA.x + width * 0.06),
			speed: 0.028,
			targetX: meetA.x,
			targetY: meetA.y,
			nextTargetAt: 0,
			tailPhase: 0,
			wagPhase: 0,
			kind: "koi",
			turnRate: 0,
			depthPhase: 0,
			cruisePhase: 0,
			fleeUntil: 0,
			meetFx: 0.47,
			meetFy: 0.58,
			introBoost: 2.7,
			met: false,
			entered: false,
		},
		{
			x: width * 1.06,
			y: height * 0.9,
			angle: Math.atan2(meetB.y - height * 0.9, meetB.x - width * 1.06),
			speed: 0.022,
			targetX: meetB.x,
			targetY: meetB.y,
			nextTargetAt: 0,
			tailPhase: 2.1,
			wagPhase: 0,
			kind: "koi2",
			turnRate: 0,
			depthPhase: 2.6,
			cruisePhase: 2.2,
			fleeUntil: 0,
			meetFx: 0.53,
			meetFy: 0.52,
			introBoost: 3.4,
			met: false,
			entered: false,
		},
	];
	// 汇聚同游的时长：两尾鱼各约 10s 赶到画心，留 2.5s 绕点相伴
	const introEndsAt = performance.now() + 12500;

	/** 漫游路标：横竖交替取到对面半场，鱼才会上下四方地远游而不是原地打转 */
	const pickRoamTarget = (fish: Fish) => {
		const crossX =
			fish.x > width * 0.5
				? 0.06 + Math.random() * 0.34
				: 0.6 + Math.random() * 0.34;
		const crossY =
			fish.y > height * 0.5
				? 0.1 + Math.random() * 0.3
				: 0.6 + Math.random() * 0.3;
		if (Math.random() < 0.5) {
			fish.targetX = width * crossX;
			fish.targetY = height * (0.1 + Math.random() * 0.82);
		} else {
			fish.targetY = height * crossY;
			fish.targetX = width * (0.08 + Math.random() * 0.84);
		}
	};
	const dragonfly: Dragonfly = {
		x: width * 0.5,
		y: height * 0.3,
		vx: 0,
		vy: 0,
		hoverX: width * 0.5,
		hoverY: height * 0.3,
		nextMoveAt: 0,
		jitterSeed: Math.random() * 100,
		altPhase: Math.random() * Math.PI * 2,
	};

	/** 指下涟漪惊动近处的活物：鱼掉头急游，蜻蜓弹射换位 */
	const startleCreatures = (x: number, y: number) => {
		const now = performance.now();
		for (const fish of fishes) {
			if (Math.hypot(fish.x - x, fish.y - y) > 170) continue;
			// 入场汇聚阶段只受惊加速，不改路线，汇合编排不被打断
			if (!fish.entered) {
				fish.fleeUntil = now + 900;
				continue;
			}
			const away =
				Math.atan2(fish.y - y, fish.x - x) + (Math.random() - 0.5) * 0.8;
			fish.targetX = Math.min(
				width * 0.92,
				Math.max(width * 0.08, fish.x + Math.cos(away) * 280),
			);
			fish.targetY = Math.min(
				height * 0.94,
				Math.max(height * 0.1, fish.y + Math.sin(away) * 260),
			);
			fish.nextTargetAt = now + 2600;
			fish.fleeUntil = now + 1300;
		}
		if (Math.hypot(dragonfly.x - x, dragonfly.y - y) < 150) {
			dragonfly.hoverX = width * (0.12 + Math.random() * 0.76);
			dragonfly.hoverY = height * (0.1 + Math.random() * 0.3);
			dragonfly.nextMoveAt = now + 2600;
		}
	};

	// 精灵异步加载键控，就绪前只画涟漪
	let creatureSprites: CreatureSprites | null = null;
	buildCreatureSprites(dpr)
		.then((sprites) => {
			if (!signal.aborted) creatureSprites = sprites;
		})
		.catch(() => {
			// 精灵构建失败：活物缺席，画卷与涟漪不受影响
		});

	const updateCreatures = (now: number, dt: number) => {
		const seconds = Math.min(dt, 48) / 1000;
		for (let i = 0; i < fishes.length; i++) {
			const fish = fishes[i];
			if (!fish.entered) {
				// 汇聚点周围缓缓绕圈：抵达后等同伴靠拢，同游一会儿再散场
				const mx = width * fish.meetFx;
				const my = height * fish.meetFy;
				const orbit = now * 0.0006 + i * Math.PI;
				fish.targetX = mx + Math.cos(orbit) * 48;
				fish.targetY = my + Math.sin(orbit * 1.25) * 30;
				if (now > introEndsAt) {
					fish.entered = true;
					fish.nextTargetAt = 0;
				}
			} else if (now > fish.nextTargetAt) {
				pickRoamTarget(fish);
				fish.nextTargetAt = now + 4200 + Math.random() * 5200;
			}
			const want = Math.atan2(fish.targetY - fish.y, fish.targetX - fish.x);
			let diff = want - fish.angle;
			while (diff > Math.PI) diff -= Math.PI * 2;
			while (diff < -Math.PI) diff += Math.PI * 2;
			const steer = diff * Math.min(1, dt * 0.0016);
			fish.angle += steer;
			// 转向角速度（rad/s）做低通，侧倾与摆尾都取平滑后的值
			const rate = steer / Math.max(seconds, 0.001);
			fish.turnRate += (rate - fish.turnRate) * Math.min(1, dt * 0.008);
			// 摆尾相位积分：频率跟转向角速度走，但相位逐帧累加——若用绝对时间乘变频率，
			// 转弯时频率一变相位就瞬跳，鱼身会高频乱颤
			const wagSpeed = 1 + Math.min(1.4, Math.abs(fish.turnRate) * 0.55);
			fish.wagPhase += (dt / 240) * wagSpeed;
			// 巡游节奏 + 受惊冲刺：速度不再恒定，忽快忽慢像真鱼
			const cruise = 0.82 + 0.3 * Math.sin(now * 0.00045 + fish.cruisePhase);
			const flee = now < fish.fleeUntil ? 1.9 : 1;
			const dist = Math.hypot(fish.targetX - fish.x, fish.targetY - fish.y);
			// 入场冲刺到画心后收速，绕点相伴时保持闲庭信步
			if (!fish.met && dist < 110) fish.met = true;
			const boost = fish.met || fish.entered ? 1 : fish.introBoost;
			const step =
				fish.speed * boost * flee * cruise * dt * Math.min(1, dist / 60 + 0.2);
			fish.x += Math.cos(fish.angle) * step;
			fish.y += Math.sin(fish.angle) * step;
			// 偶尔摆尾带一圈细涟漪
			if (Math.random() < dt * 0.00012) {
				spawn(fish.x, fish.y, 0.22);
			}
		}
		if (now > dragonfly.nextMoveAt) {
			dragonfly.hoverX = width * (0.12 + Math.random() * 0.76);
			dragonfly.hoverY = height * (0.1 + Math.random() * 0.3);
			dragonfly.nextMoveAt = now + 1800 + Math.random() * 3200;
		}
		// 弹簧-阻尼悬停：窜飞起步、到点回摆的微晃都从动力学里自然长出来
		const tx =
			dragonfly.hoverX + Math.sin(now / 300 + dragonfly.jitterSeed) * 6;
		const ty =
			dragonfly.hoverY + Math.cos(now / 260 + dragonfly.jitterSeed * 1.7) * 4;
		const stiffness = 26;
		const damping = 8;
		dragonfly.vx +=
			((tx - dragonfly.x) * stiffness - dragonfly.vx * damping) * seconds;
		dragonfly.vy +=
			((ty - dragonfly.y) * stiffness - dragonfly.vy * damping) * seconds;
		dragonfly.x += dragonfly.vx * seconds;
		dragonfly.y += dragonfly.vy * seconds;
	};

	const drawArcRing = (
		x: number,
		y: number,
		radius: number,
		alpha: number,
		segs: Segment[],
		widthScale: number,
	) => {
		ctx.lineCap = "round";
		for (const seg of segs) {
			ctx.beginPath();
			ctx.arc(x, y, radius, seg.start, seg.start + seg.len);
			ctx.strokeStyle = `rgba(${INK}, ${(0.2 * alpha).toFixed(3)})`;
			ctx.lineWidth = 1.8 * widthScale;
			ctx.stroke();
			ctx.beginPath();
			ctx.arc(x, y, radius + 2.2, seg.start + 0.05, seg.start + seg.len - 0.05);
			ctx.strokeStyle = `rgba(255, 255, 255, ${(0.5 * alpha).toFixed(3)})`;
			ctx.lineWidth = 1.1 * widthScale;
			ctx.stroke();
		}
	};

	let frame = 0;
	let lastNow = performance.now();
	const render = () => {
		frame = requestAnimationFrame(render);
		const now = performance.now();
		const dt = Math.min(64, now - lastNow);
		lastNow = now;
		if (document.hidden || width < 2 || height < 2) return;
		// 封面淡出（交接给拼合阶段）后停绘；inline opacity 未设置时是空串，不能直接 Number()
		const inlineOpacity = cover.style.opacity;
		if (inlineOpacity !== "" && Number(inlineOpacity) < 0.02) return;

		if (now > nextIdleDrop) {
			spawn(
				width * (0.1 + Math.random() * 0.8),
				height * (0.1 + Math.random() * 0.8),
				0.3 + Math.random() * 0.25,
			);
			nextIdleDrop =
				now + IDLE_DROP_MIN + Math.random() * (IDLE_DROP_MAX - IDLE_DROP_MIN);
		}

		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, width, height);

		updateCreatures(now, dt);
		if (creatureSprites) {
			for (const fish of fishes) drawFish(ctx, fish, creatureSprites, now);
		}

		// 飞行层独立重绘：蜻蜓永远在遮挡层之上
		if (airCtx) {
			airCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
			airCtx.clearRect(0, 0, width, height);
			if (creatureSprites) {
				drawDragonfly(airCtx, dragonfly, creatureSprites, now);
			}
		}

		if (pointer.active) {
			const glow = ctx.createRadialGradient(
				pointer.x,
				pointer.y,
				0,
				pointer.x,
				pointer.y,
				130,
			);
			glow.addColorStop(0, "rgba(96, 88, 70, 0.05)");
			glow.addColorStop(1, "rgba(96, 88, 70, 0)");
			ctx.fillStyle = glow;
			ctx.fillRect(pointer.x - 130, pointer.y - 130, 260, 260);
		}

		for (let i = ripples.length - 1; i >= 0; i--) {
			const ripple = ripples[i];
			const age = now - ripple.born;
			if (age > RIPPLE_LIFE) {
				ripples.splice(i, 1);
				continue;
			}
			const progress = age / RIPPLE_LIFE;
			const fade = (1 - progress) * (1 - progress);
			const alpha = fade * ripple.strength;
			const radius = 10 + progress * (90 + 110 * ripple.strength);
			drawArcRing(
				ripple.x,
				ripple.y,
				radius,
				alpha,
				ripple.rings[0],
				1 - progress * 0.5,
			);
			if (radius > 34) {
				drawArcRing(
					ripple.x,
					ripple.y,
					radius * 0.62,
					alpha * 0.55,
					ripple.rings[1],
					0.8,
				);
			}
			const blot = Math.max(0, 1 - progress * 2.8);
			if (blot > 0) {
				ctx.beginPath();
				ctx.arc(ripple.x, ripple.y, 1.5 + 2.5 * blot, 0, Math.PI * 2);
				ctx.fillStyle = `rgba(${INK}, ${(0.3 * blot * ripple.strength).toFixed(3)})`;
				ctx.fill();
			}
		}
	};
	frame = requestAnimationFrame(render);
	signal.addEventListener("abort", () => cancelAnimationFrame(frame), {
		once: true,
	});
}
