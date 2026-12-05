const sharp = require("sharp");

const SRC =
	"C:/Users/10441/.qoder-cn/tmp/C--Users-10441-OneDrive----GitHub-qgxs-blog/images/b4c81858-a210-4362-af9d-a651876a9e84/98215016-3fc9-46f0-99c1-84d447a402d6.png";
// 字形并集 621..1343 x 342..617：左右留 32，上 26，底部 18 以避开副标题
const CROP = { left: 589, top: 316, width: 787, height: 320 };
const PAPER = [237, 231, 222];
const INK = [30, 30, 28];
const INK_RGB = [27, 26, 24];

const clamp01 = (v) => Math.min(1, Math.max(0, v));

(async () => {
	const { data, info } = await sharp(SRC).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
	const { width, channels } = info;
	const L = (R, G, B) => 0.299 * R + 0.587 * G + 0.114 * B;

	const out = Buffer.alloc(CROP.width * CROP.height * 4);

	for (let y = 0; y < CROP.height; y++) {
		for (let x = 0; x < CROP.width; x++) {
			const sx = CROP.left + x;
			const sy = CROP.top + y;
			const si = (sy * width + sx) * channels;
			const R = data[si];
			const G = data[si + 1];
			const B = data[si + 2];

			// 每通道求墨量、取最小：比纸更亮的色（粉花瓣 R 通道）直接归零
			let a = Math.min(
				(PAPER[0] - R) / (PAPER[0] - INK[0]),
				(PAPER[1] - G) / (PAPER[1] - INK[1]),
				(PAPER[2] - B) / (PAPER[2] - INK[2]),
			);
			a = clamp01(a * 1.09);
			if (a < 0.12) a = 0;

			// 绿相（荷叶/莲蓬/茎）与蓝相（蜻蜓翅翼）一律剔除
			if (G - R >= 4) a = 0;
			else if (B - R >= 5 || B - G >= 6) a = 0;

			// 左上：花瓣/花心侵入区（O 字墨迹起于 y=380）
			if (sy < 377 && sx < 720) a = 0;
			else if (sy <= 394 && sx < 720 && R - B > 18) a = 0;
			// 荷花主体区：只保留中性浓墨（若与 O 边缘相接也不误伤）
			if (sx < 648 && sy < 396 && !(Math.max(R, G, B) - Math.min(R, G, B) < 18 && L(R, G, B) < 90)) {
				a = 0;
			}
			// 蜻蜓躯体矩形（验证过与字形墨迹无交叠）
			if (sx >= 688 && sx <= 800 && sy >= 300 && sy <= 372) a = 0;
			// 小荷叶轮廓与上方草茎的浅灰残影
			if (sx >= 699 && sx <= 869 && sy <= 379) a = 0;
			else if (sx >= 699 && sx <= 869 && sy <= 398 && a < 0.3) a = 0;
			if ((sx >= 916 && sx <= 932) && sy <= 340) a = 0;
			if ((sx >= 1222 && sx <= 1250) && sy <= 361) a = 0;
			// 裁剪左缘：花瓣残边
			if (sx <= 594) a = 0;

			const di = (y * CROP.width + x) * 4;
			out[di] = INK_RGB[0];
			out[di + 1] = INK_RGB[1];
			out[di + 2] = INK_RGB[2];
			out[di + 3] = Math.round(a * 255);
		}
	}

	const raw = { width: CROP.width, height: CROP.height, channels: 4 };
	const webp = await sharp(out, { raw })
		.webp({ quality: 92, alphaQuality: 95, effort: 6 })
		.toBuffer();
	require("node:fs").writeFileSync("vibe_images/title-oddg-v2.webp", webp);
	console.log("webp bytes:", webp.length, "dims:", CROP.width, "x", CROP.height);

	await sharp(out, { raw })
		.resize({ width: Math.round(CROP.width * 0.8) })
		.png()
		.toBuffer()
		.then(async (png) => {
			const meta = await sharp(png).metadata();
			await sharp({
				create: { width: meta.width + 80, height: meta.height + 80, channels: 4, background: "#ffffff" },
			})
				.composite([{ input: png, left: 40, top: 40 }])
				.png()
				.toFile("vibe_images/title-oddg-v2-preview.png");
		});
	console.log("done");
})();
