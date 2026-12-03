// 포지션 비트 순서는 scripts/build_data.py 의 POS 와 반드시 같아야 함
export const POS = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LM', 'RM', 'LW', 'RW', 'ST'];
export const bit = (p) => 1 << POS.indexOf(p);
export const posOf = (mask) => POS.filter((_, i) => mask & (1 << i));

export const POS_GROUP = {
  GK: 'GK',
  CB: 'DEF', LB: 'DEF', RB: 'DEF', LWB: 'DEF', RWB: 'DEF',
  DM: 'MID', CM: 'MID', AM: 'MID', LM: 'MID', RM: 'MID',
  LW: 'ATT', RW: 'ATT', ST: 'ATT',
};

// 슬롯에 넣을 수 있는 "그 시즌 실제로 뛴 포지션"
// 윙백은 원본 데이터에 별도 포지션이 없어서 풀백/측면 미드필더를 인정
export const SLOT_ACCEPTS = {
  GK: ['GK'], CB: ['CB'], LB: ['LB'], RB: ['RB'],
  LWB: ['LB', 'LM'], RWB: ['RB', 'RM'],
  DM: ['DM'], CM: ['CM'], AM: ['AM'], LM: ['LM'], RM: ['RM'],
  LW: ['LW'], RW: ['RW'], ST: ['ST'],
};
export const acceptMask = (slotPos) => SLOT_ACCEPTS[slotPos].reduce((m, p) => m | bit(p), 0);

const S = (id, pos, x, y) => ({ id, pos, x, y });
const GK = S('GK', 'GK', 50, 90);
const BACK4 = [S('LB', 'LB', 13, 70), S('CB1', 'CB', 37, 75), S('CB2', 'CB', 63, 75), S('RB', 'RB', 87, 70)];
const BACK3 = [S('CB1', 'CB', 24, 74), S('CB2', 'CB', 50, 77), S('CB3', 'CB', 76, 74)];
const FRONT3 = [S('LW', 'LW', 16, 24), S('ST', 'ST', 50, 14), S('RW', 'RW', 84, 24)];
const FRONT2 = [S('ST1', 'ST', 35, 15), S('ST2', 'ST', 65, 15)];

export const FORMATIONS = [
  { id: '4-3-3', slots: [GK, ...BACK4, S('CM1', 'CM', 24, 48), S('CM2', 'CM', 50, 53), S('CM3', 'CM', 76, 48), ...FRONT3] },
  { id: '4-3-3 (홀딩)', slots: [GK, ...BACK4, S('CM1', 'CM', 27, 46), S('DM', 'DM', 50, 57), S('CM2', 'CM', 73, 46), ...FRONT3] },
  { id: '4-4-2', slots: [GK, ...BACK4, S('LM', 'LM', 13, 45), S('CM1', 'CM', 37, 50), S('CM2', 'CM', 63, 50), S('RM', 'RM', 87, 45), ...FRONT2] },
  { id: '4-2-3-1', slots: [GK, ...BACK4, S('DM1', 'DM', 35, 56), S('DM2', 'DM', 65, 56), S('LW', 'LW', 15, 31), S('AM', 'AM', 50, 35), S('RW', 'RW', 85, 31), S('ST', 'ST', 50, 13)] },
  { id: '4-1-2-1-2', slots: [GK, ...BACK4, S('DM', 'DM', 50, 58), S('CM1', 'CM', 26, 46), S('CM2', 'CM', 74, 46), S('AM', 'AM', 50, 34), ...FRONT2] },
  { id: '3-5-2', slots: [GK, ...BACK3, S('LWB', 'LWB', 10, 47), S('CM1', 'CM', 31, 47), S('DM', 'DM', 50, 56), S('CM2', 'CM', 69, 47), S('RWB', 'RWB', 90, 47), ...FRONT2] },
  { id: '3-4-3', slots: [GK, ...BACK3, S('LWB', 'LWB', 11, 49), S('CM1', 'CM', 37, 52), S('CM2', 'CM', 63, 52), S('RWB', 'RWB', 89, 49), ...FRONT3] },
  { id: '5-3-2', slots: [GK, S('LWB', 'LWB', 8, 61), ...BACK3.map((s) => ({ ...s, y: s.y + 1 })), S('RWB', 'RWB', 92, 61), S('CM1', 'CM', 24, 45), S('CM2', 'CM', 50, 49), S('CM3', 'CM', 76, 45), ...FRONT2] },
];
export const formationById = (id) => FORMATIONS.find((f) => f.id === id);
