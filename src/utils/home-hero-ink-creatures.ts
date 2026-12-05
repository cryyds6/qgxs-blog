/**
 * 水墨活物精灵：鱼与蜻蜓是真实手绘水墨素材（以用户参考图为画风锚点绘制），
 * 加载后做"白纸键控"——从画布四边泛洪填充纸白并挖成透明，
 * 再按主体包围盒裁切、缩放到显示宽度，得到可直接贴图的精灵。
 * 每帧只做 transform 贴图；游动、摆尾侧倾由 home-hero-water 驱动。
 */

export type Sprite = {
	canvas: HTMLCanvasElement;
	w: number;
	h: number;
};

export type CreatureSprites = {
	koi: Sprite;
	koi2: Sprite;
	fly: Sprite;
};

const SPRITE_BASE = `${import.meta.env.BASE_URL}hero-cover/`;
// 严格纸白阈值：低于它的像素（墨、色、稍暗的纸晕）都不参与泛洪，
// 鱼肚、飘尾这些被笔画围住或自身发灰的部分不会被误挖
const PAPER_WHITE = 244;

function keyPaperWhite(
	ctx: CanvasRenderingContext2D,
	width: number,
	height: number,
): ImageData {
	const image = ctx.getImageData(0, 0, width, height);
	const data = image.data;
	const visited = new Uint8Array(width * height);
	const stack: number[] = [];
	const isPaper = (idx: number) => {
		const p = idx * 4;
		return (
			data[p] >= PAPER_WHITE &&
			data[p + 1] >= PAPER_WHITE &&
			data[p + 2] >= PAPER_WHITE
		);
	};
	const seed = (x: number, y: number) => {
		const idx = y * width + x;
		if (visited[idx] === 0 && isPaper(idx)) {
			visited[idx] = 1;
			stack.push(idx);
		}
	};
	for (let x = 0; x < width; x++) {
		seed(x, 0);
		seed(x, height - 1);
	}
	for (let y = 0; y < height; y++) {
		seed(0, y);
		seed(width - 1, y);
	}
	while (stack.length > 0) {
		const idx = stack.pop() as number;
		data[idx * 4 + 3] = 0;
		const x = idx % width;
		const y = (idx / width) | 0;
		if (x > 0) seed(x - 1, y);
		if (x < width - 1) seed(x + 1, y);
		if (y > 0) seed(x, y - 1);
		if (y < height - 1) seed(x, y + 1);
	}
	ctx.putImageData(image, 0, 0);
	return image;
}

function contentBounds(
	image: ImageData,
): { x: number; y: number; width: number; height: number } | null {
	const { width, height, data } = image;
	let minX = width;
	let minY = height;
	let maxX = -1;
	let maxY = -1;
	for (let y = 0; y < height; y++) {
		const row = y * width;
		for (let x = 0; x < width; x++) {
			if (data[(row + x) * 4 + 3] > 12) {
				if (x < minX) minX = x;
				if (x > maxX) maxX = x;
				if (y < minY) minY = y;
				if (y > maxY) maxY = y;
			}
		}
	}
	if (maxX < minX || maxY < minY) return null;
	return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

async function loadSprite(
	url: string,
	displayWidth: number,
	dpr: number,
): Promise<Sprite> {
	const img = new Image();
	img.src = url;
	await img.decode();
	const source = document.createElement("canvas");
	source.width = img.naturalWidth;
	source.height = img.naturalHeight;
	const ctx = source.getContext("2d", { willReadFrequently: true });
	if (!ctx) throw new Error("2d context unavailable");
	ctx.drawImage(img, 0, 0);

	const image = keyPaperWhite(ctx, source.width, source.height);
	const bounds = contentBounds(image);
	if (!bounds) throw new Error("sprite content missing");

	const w = displayWidth;
	const h = (displayWidth * bounds.height) / bounds.width;
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.round(w * dpr));
	canvas.height = Math.max(1, Math.round(h * dpr));
	const out = canvas.getContext("2d");
	if (!out) throw new Error("2d context unavailable");
	out.imageSmoothingQuality = "high";
	out.drawImage(
		source,
		bounds.x,
		bounds.y,
		bounds.width,
		bounds.height,
		0,
		0,
		canvas.width,
		canvas.height,
	);
	return { canvas, w, h };
}

export async function buildCreatureSprites(
	dpr: number,
): Promise<CreatureSprites> {
	const [koi, koi2, fly] = await Promise.all([
		loadSprite(`${SPRITE_BASE}koi.webp`, 120, dpr),
		loadSprite(`${SPRITE_BASE}koi2.webp`, 104, dpr),
		loadSprite(`${SPRITE_BASE}dragonfly.webp`, 92, dpr),
	]);
	return { koi, koi2, fly };
}

/** 贴图：以精灵中心为锚点旋转；scaleX/scaleY 表达侧倾与高度，skewX 给游动时的身体扭摆 */
export function drawSprite(
	ctx: CanvasRenderingContext2D,
	sprite: Sprite,
	x: number,
	y: number,
	angle: number,
	scaleX = 1,
	scaleY = 1,
	skewX = 0,
): void {
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(angle);
	if (skewX !== 0) ctx.transform(1, 0, skewX, 1, 0, 0);
	if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
	ctx.drawImage(
		sprite.canvas,
		-sprite.w / 2,
		-sprite.h / 2,
		sprite.w,
		sprite.h,
	);
	ctx.restore();
}
