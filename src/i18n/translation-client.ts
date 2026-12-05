import type I18nKey from "./i18nKey";
import { active } from "./languages/active.generated";

/**
 * 客户端 i18n：只打包站点当前语言。
 * 服务端与构建脚本仍用 translation.ts（全语言），浏览器 chunk 不再整包下载。
 */
export function i18n(key: I18nKey): string {
	return active[key];
}
