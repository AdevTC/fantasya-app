// Colores para las gráficas (recharts dibuja en SVG y no entiende var(--…) en
// sus atributos, así que se resuelven aquí según el tema).

export const SERIES_COLORS = [
    '#E23A4E', '#2FD3E3', '#F7B937', '#A78BFA', '#34D399',
    '#4EA8FF', '#FF8A4C', '#D9467A', '#8FBF3A', '#9AA3BF',
    '#F0679A', '#5EEAD4',
];

export function chartTheme(theme) {
    const dark = theme === 'dark';
    return {
        grid: dark ? '#26304F' : '#DCE2EE',
        tick: dark ? '#9AA3BF' : '#56607C',
        tooltip: {
            contentStyle: {
                backgroundColor: dark ? '#111729' : '#FFFFFF',
                border: `1px solid ${dark ? '#26304F' : '#DCE2EE'}`,
                borderRadius: 12,
                color: dark ? '#F2F4FA' : '#0B1022',
            },
            labelStyle: { color: dark ? '#F2F4FA' : '#0B1022', fontWeight: 700 },
            itemStyle: { color: dark ? '#F2F4FA' : '#0B1022' },
            cursor: { fill: dark ? 'rgba(255,255,255,0.04)' : 'rgba(11,16,34,0.04)' },
        },
        brand: dark ? '#E23A4E' : '#D22B40',
        up: dark ? '#34D399' : '#0E7A4D',
        down: dark ? '#FF6B6B' : '#C42F2F',
        gold: dark ? '#F7B937' : '#946100',
        cyan: dark ? '#2FD3E3' : '#0A7C8A',
        muted: dark ? '#9AA3BF' : '#56607C',
        series: SERIES_COLORS,
    };
}
