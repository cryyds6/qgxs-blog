const sharp = require("sharp");

const smoothstep = (a, b, x) => {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
	return t * t * (3 - 2 * t);
};

(async () => {
	const SRC = "public/hero-cover/pond.webp";
	const { data, info } = await sharp(SRC).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
	const { width, height, channels } = info;
	const out = Buffer.from(data);

	// 纸白基准 (241,237,226) -> 中性白
	const gains = [255 / 241, 255 / 237, 255 / 226];

	for (let i = 0; i < out.length; i += channels) {
		let R = Math.min(255, out[i] * gains[0]);
		let G = Math.min(255, out[i + 1] * gains[1]);
		let B = Math.min(255, out[i + 2] * gains[2]);

		const yel = G - B; // 宣纸的暖黄度量：粉/洋红≈0，石青/墨≈0，黄纸 20~90
		const green = G - R; // 荷叶/茎的绿度量，>0 时保护
		// 暖纸白化：两遍收敛，浓黄（莲蓬、花瓣浓彩）由上限保护
		const wWarm = smoothstep(9, 24, yel) * (1 - smoothstep(50, 90, yel)) * (1 - smoothstep(0, 8, green));
		if (wWarm > 0.001) {
			for (let pass = 0; pass < 2; pass++) {
				R += (255 - R) * wWarm;
				G += (255 - G) * wWarm;
				B += (255 - B) * wWarm;
			}
		}
		// 中性近白收口：抹掉残余的灰白纸纹
		const mn = Math.min(R, G, B);
		const mx = Math.max(R, G, B);
		const dev = 255 - mn;
		const chroma = mx - mn;
		const wSnap = (1 - smoothstep(8, 36, dev)) * (1 - smoothstep(10, 30, chroma));
		if (wSnap > 0.001) {
			R += (255 - R) * wSnap;
			G += (255 - G) * wSnap;
			B += (255 - B) * wSnap;
		}
		// 边框晕圈：残留在图像外缘的粉灰纸渍，按几何距离清除；护绿(荷叶)与中性(石头)
		const x = (i / channels) % width;
		const y = Math.floor(i / channels / width);
		const d = Math.min(x, width - 1 - x, y, height - 1 - y);
		const edgeS = 1 - smoothstep(30, 150, d);
		if (edgeS > 0.001) {
			const wEdge = edgeS * smoothstep(10, 20, chroma) * (1 - smoothstep(4, 12, green));
			if (wEdge > 0.001) {
				for (let pass = 0; pass < 2; pass++) {
					R += (255 - R) * wEdge;
					G += (255 - G) * wEdge;
					B += (255 - B) * wEdge;
				}
			}
		}
		out[i] = Math.round(R);
		out[i + 1] = Math.round(G);
		out[i + 2] = Math.round(B);
	}

	const raw = { width, height, channels };
	await sharp(out, { raw }).webp({ quality: 92, alphaQuality: 95 }).toFile("vibe_images/pond-white.webp");
	await sharp(out, { raw }).resize({ width: 1000 }).png().toFile("vibe_images/pond-preview-after.png");

	const crops = [
		["stones", 1050, 600, 400, 300],
		["lotus", 330, 80, 360, 300],
		["corner", 0, 0, 500, 350],
	];
	for (const [name, left, top, w, h] of crops) {
		const before = await sharp(SRC).extract({ left, top, width: w, height: h }).png().toBuffer();
		const after = await sharp(out, { raw }).extract({ left, top, width: w, height: h }).png().toBuffer();
		await sharp({ create: { width: w * 2 + 8, height: h, channels: 4, background: "#888" } })
			.composite([
				{ input: before, left: 0, top: 0 },
				{ input: after, left: w + 8, top: 0 },
			])
			.png()
			.toFile(`vibe_images/pond-crop-${name}.png`);
	}
	console.log("done");
})();
