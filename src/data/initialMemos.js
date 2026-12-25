// 正式版本从空列表开始。本地开发时，若存在 samples.local.js（已被 git 忽略）则载入其中的示例
const localSamples = import.meta.env.DEV ? import.meta.glob('./samples.local.js', { eager: true }) : {};

export const INITIAL_MEMOS = Object.values(localSamples).flatMap((m) => m.createSamples());
