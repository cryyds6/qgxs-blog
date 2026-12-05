import I18nKey from "@/i18n/i18nKey";
import type { EventType } from "@/utils/calendar-events";

// 4 类事件的颜色/图标/标签映射
// 灰虹 Mistral v2：色条/圆点用 bright 装饰层，胶囊用 tint 底 + deep 字
// 修改这里即可调整全站日历配色

export type EventTypeMeta = {
	type: EventType;
	labelKey: I18nKey;
	icon: string;
	// 主色：用于色条 background 和圆点
	dotClass: string;
	barClass: string;
	// 胶囊背景（tint 底 + deep 字）
	chipClass: string;
};

export const eventTypeMeta: Record<EventType, EventTypeMeta> = {
	holiday: {
		type: "holiday",
		labelKey: I18nKey.calendarHoliday,
		icon: "material-symbols:celebration",
		dotClass: "bg-(--brk-red)",
		barClass: "bg-(--brk-red)",
		chipClass: "bg-(--tnt-red) text-(--dpk-red)",
	},
	birthday: {
		type: "birthday",
		labelKey: I18nKey.calendarBirthday,
		icon: "material-symbols:cake",
		dotClass: "bg-(--brk-purple)",
		barClass: "bg-(--brk-purple)",
		chipClass: "bg-(--tnt-purple) text-(--dpk-purple)",
	},
	schedule: {
		type: "schedule",
		labelKey: I18nKey.calendarSchedule,
		icon: "material-symbols:event",
		dotClass: "bg-(--brk-blue)",
		barClass: "bg-(--brk-blue)",
		chipClass: "bg-(--tnt-blue) text-(--dpk-blue)",
	},
	post: {
		type: "post",
		labelKey: I18nKey.calendarPost,
		icon: "material-symbols:article",
		dotClass: "bg-(--brk-cyan)",
		barClass: "bg-(--brk-cyan)",
		chipClass: "bg-(--tnt-cyan) text-(--dpk-cyan)",
	},
};
