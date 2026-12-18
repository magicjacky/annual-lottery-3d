/* 年会 3D 抽奖大屏 · 活动配置层（由 annual-lottery-3d Skill 自动生成或更新）
 * 修改本文件即可定制公司标题、3D 立体字阵、默认皮肤与奖项档位，无需改动底层 3D 引擎。
 */
window.LOTTERY_CONFIG = {
  storageKey: 'lottery2027.state.v1',
  eventTitle: '2027 公司年会抽奖',
  eventEnSub: '2027 · ANNUAL CEREMONY',
  eventCnSub: '荣耀之夜 · 幸运加冕',
  heroText: '2027',
  defaultTheme: 'red',
  prizes: [
    { id: 'prize_third', name: '三等奖', count: 10, reveal: 'matrix', kind: 'normal', rank: 1, order: 0 },
    { id: 'prize_second', name: '二等奖', count: 3, reveal: 'blindbox', kind: 'normal', rank: 2, order: 1 },
    { id: 'prize_first', name: '一等奖', count: 1, reveal: 'spotlight', kind: 'normal', rank: 3, order: 2 },
    { id: 'prize_grand', name: '特等奖', count: 1, reveal: 'grand', kind: 'normal', rank: 4, order: 3 }
  ]
};
