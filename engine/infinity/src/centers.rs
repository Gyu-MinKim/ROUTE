use super::Shape;

// The full-sized landmark has half-extent 34. Rasterize the set of
// forbidden centers once, then visit the stops with the least room first.
struct Mask {
    width: i32,
    height: i32,
    stride: i32,
    cells: Vec<u8>,
}
impl Mask {
    fn block(&mut self, [x, y, u, v, p]: Shape) {
        let (dx, dy) = (u - x, v - y);
        let left = 36.max(x.min(u) - p - 34);
        let right = (self.width - 36).min(x.max(u) + p + 34);
        let bottom = (self.height - 36).min(y.max(v) + p + 34);
        // For diagonal lines solve the separating-axis test for the
        // interval of x coordinates forbidden at each integer y.
        let reach = if p != 0 && dy != 0 {
            ((p as i64).pow(2) * (i64::from(dx).pow(2) + i64::from(dy).pow(2))).isqrt() as i32
                + 34 * (dx.abs() + dy.abs())
        } else {
            0
        };
        for row in 36.max(y.min(v) - p - 34)..=bottom {
            let (mut l, mut r) = (left, right);
            if p != 0 && dy != 0 {
                let center = x * dy.abs() + dx * (row - y) * dy.signum();
                l = l.max(-(reach - center).div_euclid(dy.abs()));
                r = r.min((center + reach).div_euclid(dy.abs()));
            }
            let base = row * self.stride;
            if l <= r {
                self.cells[(base + l) as usize..=(base + r) as usize].fill(1);
            }
        }
    }
}

pub(super) fn assign(
    nodes: &[i32],
    shapes: &[Shape],
    width: i32,
    height: i32,
    vertical: bool,
    split: i32,
    divided: bool,
) -> Vec<(usize, i32, i32)> {
    const RANGE: i32 = 176;
    let stride = width + 1;
    let mut mask = Mask {
        width,
        height,
        stride,
        cells: vec![0; (stride * (height + 1)) as usize],
    };
    for &shape in shapes {
        mask.block(shape);
    }
    let mut available = Vec::new();
    for (i, node) in nodes.chunks_exact(3).enumerate() {
        let (x, y) = (node[1], node[2]);
        let mut near = 0;
        let mut pts = Vec::new();
        for v in 36.max(y - RANGE)..=(height - 36).min(y + RANGE) {
            let base = v * stride;
            for u in 36.max(x - RANGE)..=(width - 36).min(x + RANGE) {
                let idx = base + u;
                if mask.cells[idx as usize] != 0 {
                    continue;
                }
                if divided
                    && ((if vertical { x } else { y }) < split)
                        != ((if vertical { u } else { v }) < split)
                {
                    continue;
                }
                let d = (u - x).pow(2) + (v - y).pow(2);
                if d > RANGE * RANGE {
                    continue;
                }
                if d <= 120 * 120 {
                    near += 1;
                }
                pts.push(idx);
            }
        }
        available.push((near, i, pts));
    }
    available.sort_unstable_by_key(|(near, i, pts)| (*near, pts.len(), *i));
    let mut output = Vec::new();
    for (_, i, pts) in available {
        let (x, y) = (nodes[3 * i + 1], nodes[3 * i + 2]);
        let best = pts
            .into_iter()
            .filter(|&idx| mask.cells[idx as usize] == 0)
            .map(|idx| (idx % stride, idx / stride))
            .min_by_key(|&(u, v)| (u - x).pow(2) + (v - y).pow(2));
        if let Some((u, v)) = best {
            output.push((i, u, v));
            mask.block([u - 36, v - 36, u + 36, v + 36, 0]);
        }
    }
    output
}
