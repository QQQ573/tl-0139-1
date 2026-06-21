export const TETRA_VERTICES_ARRAY = [
  0, 1.5, 0,
  1, -0.5, 0,
  -0.5, -0.5, 0.8660254,
  -0.5, -0.5, -0.8660254,
];

export const VERTEX_NAMES = ['A (顶)', 'B', 'C', 'D'];

export const EDGE_INDICES = [
  [0, 1], [0, 2], [0, 3],
  [1, 2], [1, 3], [2, 3],
];

export const EDGE_NAMES = ['AB', 'AC', 'AD', 'BC', 'BD', 'CD'];

export const PRESETS = [
  {
    name: '过顶点 (三角形)',
    description: '截面过顶点 A，与三条侧棱相交，截出三角形',
    theta: 1.0472,
    phi: 0,
    distance: 0.75,
  },
  {
    name: '平行底面 (三角形)',
    description: '截面平行于底面 BCD，截出与底面相似的三角形',
    theta: 0,
    phi: 0,
    distance: 0.4,
  },
  {
    name: '斜截 (四边形)',
    description: '截面与四条棱相交，截出四边形',
    theta: 1.2496,
    phi: 0,
    distance: 0.2,
  },
  {
    name: '过棱 (三角形)',
    description: '截面过棱 AB，与对棱 CD 相交',
    theta: 1.5708,
    phi: 0,
    distance: 0,
  },
  {
    name: '退化 (点)',
    description: '截面仅过顶点 A，退化为一个点',
    theta: 0,
    phi: 0,
    distance: 1.5,
  },
];

export const PRESET_JSON_SCHEMA = `{
  "presets": [
    {
      "name": "预设名称",
      "description": "描述",
      "theta": "法向极角 (弧度, 0~π)",
      "phi": "法向方位角 (弧度, -π~π)",
      "distance": "平面到原点有符号距离"
    }
  ]
}`;
