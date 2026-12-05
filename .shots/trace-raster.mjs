import { chromium } from "playwright";

const BASE = "http://localhost:4322";
const browser = await chromium.launch({ channel: "msedge", headless: true });

async function trace(url, label) {
	const page = await browser.newPage({
		viewport: { width: 390, height: 844 },
		deviceScaleFactor: 3,
		isMobile: true,
		hasTouch: true,
	});
	const cdp = await page.context().newCDPSession(page);
	await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
	await page.goto(`${BASE}${url}`, { waitUntil: "load" });
	await page.waitForTimeout(3000);

	const events = [];
	await cdp.send("Tracing.start", {
		categories: "devtools.timeline,disabled-by-default-devtools.timeline,benchmark",
		bufferUsage: 5_000_000,
	});
	const stop = new Promise((res) => {
		cdp.on("Tracing.dataCollected", (d) => {
			events.push(...d.value);
			res(undefined);
		});
	});
	for (let i = 0; i < 26; i++) {
		await page.evaluate((dy) => window.scrollBy(0, dy), 900);
		await page.waitForTimeout(110);
	}
	await cdp.send("Tracing.end");
	await stop;

	const agg = new Map();
	for (const e of events) {
		if (e.ph !== "X" && e.ph !== "x") continue;
		if (typeof e.dur !== "number") continue;
		const name = e.name;
		if (e.dur < 1000) continue;
		const cur = agg.get(name) || { n: 0, ms: 0, max: 0 };
		cur.n++;
		cur.ms += e.dur / 1000;
		cur.max = Math.max(cur.max, e.dur / 1000);
		agg.set(name, cur);
	}
	const rows = [...agg.entries()]
		.sort((a, b) => b[1].ms - a[1].ms)
		.map(([k, v]) => ({
			阶段: k,
			次数: v.n,
			合计ms: Math.round(v.ms),
			单次最大ms: Math.round(v.max),
		}));
	console.log(`\n### ${label} ${url}（移动端 CPU×4 快滑 2.9s）`);
	console.table(rows);

	// 顺带统计滤镜与大图
	const suspects = await page.evaluate(() => {
		const out = { filteredEls: [], bigImgs: 0 };
		for (const el of document.querySelectorAll("*")) {
			const f = getComputedStyle(el).filter;
			if (f && f !== "none" && f.includes("url")) {
				const r = el.getBoundingClientRect();
				out.filteredEls.push(
					`${el.className && String(el.className).slice(0, 28)} filter=${f.slice(0, 34)} 面积=${Math.round(r.width * r.height)}`,
				);
			}
		}
		out.bigImgs = [...document.images].filter(
			(i) => i.naturalWidth * i.naturalHeight > 400_000,
		).length;
		return out;
	});
	console.log("  带 SVG 滤镜的元素:", suspects.filteredEls.slice(0, 6));
	console.log("  大于 40 万像素的图:", suspects.bigImgs);
	await page.close();
}

await trace("/posts/pages-cms/", "文章页");

await browser.close();
