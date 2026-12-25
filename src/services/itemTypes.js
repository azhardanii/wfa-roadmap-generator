export const isRoadmapItem = (item) => Boolean(item) && item.type !== 'vision' && item.type !== 'habit';
export const isVisionItem = (item) => item?.type === 'vision';
export const isHabitDoc = (item) => item?.type === 'habit';
export const TYPE_LABELS = { roadmap: 'roadmap', vision: 'vision board', habit: 'habit' };
export const typeLabel = (type) => TYPE_LABELS[type] || 'roadmap';
