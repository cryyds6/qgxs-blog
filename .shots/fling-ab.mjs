import { chromium } from "playwright";

const browser = await chromium.launch({ channel: "msedge", headless: true });

async function fling(url, label) {
	const page = await browser.newPage({
		viewport: { width: 390, height: 844 },
		deviceScaleFactor: 3,
		isMobile: true,
		hasTouch: true,
	});
	const cdp = await page.context().newCDPSession(page);
	await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
	await page.goto(url, { waitUntil: "load" });
	await page.waitForTimeout(4000);

	// 全部在页内完成：滚动由 rAF 驱动，采样也在页内，避免 CDP 往返干扰
	const r = await page.evaluate(
		() =>
			new Promise((resolve) => {
				const frames = [];
				const longs = [];
				new PerformanceObserver((l) =>
					l.getEntries().forEach((e) => longs.push(Math.round(e.duration))),
				).observe({ entryTypes: ["longtask"] });
				let last = performance.now();
				let start = 0;
				const step = (t) => {
					frames.push(Math.round(t - last));
					last = t;
					if (!start) start = t;
					if (t - start < 3000) {
						// 每 ~110ms 推 900px，模拟连续快滑
						if (t - (step.__at || 0) > 110) {
							window.scrollBy(0, 900);
							step.__at = t;
						}
						requestAnimationFrame(step);
					} else {
						const raw = frames.slice(3);
						const sorted = [...raw].sort((a, b) => a - b);
						resolve({
							frames: raw.length,
							median: sorted[Math.floor(sorted.length / 2)] || 0,
							p95: sorted[Math.floor(sorted.length * 0.95)] || 0,
							worst: sorted[sorted.length - 1] || 0,
							janky: raw.filter((x) => x > 50).length,
							longTotal: longs.reduce((a, b) => a + b, 0),
							longs: longs.sort((a, b) => b - a).slice(0, 4),
						});
					}
				};
				requestAnimationFrame(step);
			}),
	);
	console.log(
		`${label.padEnd(22)} 帧数=${r.frames} 中位=${r.median}ms p95=${r.p95}ms 最差=${r.worst}ms 掉帧=${r.janky} longtask合计=${r.longTotal}ms 最大几次=${r.longs.join("/")}`,
	);
	await page.close();
}

for (const [name, path] of [
	["文章页", "/posts/ai-prompt-fix/"],
	["首页", "/"],
	["列表页", "/list/"],
]) {
	await fling(`https://www.3181314.xyz${path}`, `线上·修复前 ${name}`);
	await fling(`http://localhost:4322${path}`, `本地·修复后 ${name}`);
}
await browser.close();
