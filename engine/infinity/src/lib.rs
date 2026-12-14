//! city-v3 integer kernel. The JS adapter normalizes IDs, seed and glyph boxes.
mod centers;
type Shape = [i32; 5];

struct Stream(u32);
impl Stream {
    fn next(&mut self, n: i32) -> i32 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.0 = x;
        (x % n as u32) as i32
    }
}

fn hit([l, t, r, b]: [i32; 4], [x, y, u, v, pad]: Shape) -> bool {
    if pad == 0 {
        return l <= u && r >= x && t <= v && b >= y;
    }
    if l > x.max(u) + pad || r < x.min(u) - pad || t > y.max(v) + pad || b < y.min(v) - pad {
        return false;
    }
    let dx = u - x;
    let dy = v - y;
    let gap = ((dx * (t + b - 2 * y) - dy * (l + r - 2 * x)).abs()
        - dx.abs() * (b - t)
        - dy.abs() * (r - l)) as i64;
    gap <= 0 || gap * gap <= 4 * i64::from(pad * pad) * i64::from(dx * dx + dy * dy)
}

fn avenues(mut points: Vec<i32>, rand: &mut Stream) -> Vec<i32> {
    points.sort_unstable();
    let mut lines = Vec::new();
    let mut i = 0;
    while i < points.len() {
        let mut j = i + 1;
        while j < points.len() && points[j] - points[i] <= 48 {
            j += 1;
        }
        lines.push((points[i] + points[j - 1]) / 2 + rand.next(9) - 4);
        i = j;
    }
    lines
}

struct World {
    w: i32,
    h: i32,
    stride: usize,
    cells: Vec<Vec<Shape>>,
    shapes: Vec<Shape>,
    objects: Vec<i32>,
    checks: i32,
}

impl World {
    fn new(w: i32, h: i32) -> Self {
        let stride = (w as usize >> 7) + 1;
        Self {
            w,
            h,
            stride,
            cells: vec![Vec::new(); stride * ((h as usize >> 7) + 1)],
            objects: Vec::new(),
            shapes: Vec::new(),
            checks: 0,
        }
    }
    fn add(&mut self, shape: Shape) {
        self.shapes.push(shape);
        let [x, y, u, v, p] = shape;
        for j in (y.min(v) - p).max(0) >> 7..=(y.max(v) + p).min(self.h) >> 7 {
            for i in (x.min(u) - p).max(0) >> 7..=(x.max(u) + p).min(self.w) >> 7 {
                self.cells[j as usize * self.stride + i as usize].push(shape);
            }
        }
    }
    fn place(&mut self, obj: [i32; 7]) -> bool {
        let [_, _, x, y, width, height, _] = obj;
        let (l, r, t) = (x - width / 2, x + width / 2, y - height);
        if l < 2 || r > self.w - 2 || t < 2 || y > self.h - 2 {
            return false;
        }
        for j in t >> 7..=y >> 7 {
            for i in l >> 7..=r >> 7 {
                for &shape in &self.cells[j as usize * self.stride + i as usize] {
                    self.checks += 1;
                    if hit([l, t, r, y], shape) {
                        return false;
                    }
                }
            }
        }
        self.objects.extend(obj);
        self.add([l - 2, t - 2, r + 2, y + 2, 0]);
        true
    }
}

pub fn layout(a: &[i32]) -> Option<Vec<i32>> {
    let [w, h, count, road_seed, lot_seed, decor_seed, n, m] = a.get(..8)?.try_into().ok()?;
    if !(100..=2048).contains(&w)
        || !(100..=2048).contains(&h)
        || !(0..=5000).contains(&count)
        || !(1..=64).contains(&n)
        || !(0..=1024).contains(&m)
        || a.len() != (12 + 3 * n + 5 * m) as usize
    {
        return None;
    }
    let mut road = Stream(road_seed as u32);
    let mut lot = Stream(lot_seed as u32);
    let mut decor = Stream(decor_seed as u32);
    let mut world = World::new(w, h);
    let mut roads = Vec::new();
    let mut lots = Vec::new();
    let (nodes, obstacles) = a[8..a.len() - 4].split_at(3 * n as usize);
    for row in obstacles.chunks_exact(5) {
        if row[..4].iter().any(|x| !(-4096..=6144).contains(x)) || !matches!(row[4], 0 | 24) {
            return None;
        }
        world.add(row.try_into().ok()?);
    }
    for node in nodes.chunks_exact(3) {
        if node[0] < 0 || !(0..=w).contains(&node[1]) || !(0..=h).contains(&node[2]) {
            return None;
        }
    }
    // Axis-aligned conservative exclusion also protects the spaces between knots.
    let [district, vertical, split, seed]: [i32; 4] = a[a.len() - 4..].try_into().ok()?;
    let half = *[0, 28, 21, 14, 24, 16].get(district as usize)?;
    let bend = [0, 7, 8, 0, 0, 0][district as usize];
    if !matches!(vertical, 0 | 1) || split < 48 || split > (if vertical == 1 { w } else { h }) - 48
    {
        return None;
    }
    let mut rng = Stream(seed as u32);
    let wet = district == 1 || district == 4;
    let variant = rng.next(if wet { 4 } else { 3 });
    let accent = rng.next(65536);
    let mut offset = 0;
    let mut profile = Vec::with_capacity(50);
    let (amplitude, span) = match (district, variant) {
        (1 | 4, 3) => (9, 13),
        (1 | 4, _) => (4, 6),
        (2, _) => (8, 9),
        _ => (0, 0),
    };
    for _ in 0..=24 {
        let step = rng.next(2 * amplitude + 1) - amplitude;
        offset = (offset / 2 + step).clamp(-amplitude, amplitude);
        profile.extend([split + offset, half - rng.next(span + 1)]);
    }
    let reserve = half + bend + 3;
    if half > 0 {
        world.add(if vertical == 1 {
            [split - reserve, 0, split + reserve, h, 0]
        } else {
            [0, split - reserve, w, split + reserve, 0]
        });
    }
    let axis = |i: usize| nodes.chunks_exact(3).map(|row| row[i]).collect();
    let mut xs = avenues(axis(1), &mut road);
    let mut ys = avenues(axis(2), &mut road);
    for &x in &xs {
        roads.extend([x, 0, x, h, 10]);
        world.add([x - 5, 0, x + 5, h, 0]);
    }
    for &y in &ys {
        roads.extend([0, y, w, y, 10]);
        world.add([0, y - 5, w, y + 5, 0]);
    }
    xs.push(w + 6);
    ys.push(h + 6);
    let mut top = 0;
    for y in ys {
        let mut left = 0;
        for &x in &xs {
            if x > left + 6 && y > top + 6 {
                lots.extend([left, top, x - left - 6, y - top - 6, lot.next(2)]);
            }
            left = x + 6;
        }
        top = y + 6;
    }
    if lots.is_empty() {
        return None;
    }
    let mut retries = 0;
    let mut missing = 0;
    let tutorial = district == 0 && w == 1000 && h == 600 && n == 12;
    let mut placed = vec![false; n as usize];
    if !tutorial {
        for (i, x, y) in
            centers::assign(nodes, &world.shapes, w, h, vertical == 1, split, half != 0)
        {
            placed[i] = world.place([i as i32, 0, x, y + 34, 68, 68, nodes[3 * i]]);
        }
    }
    let sizes: &[i32] = if tutorial {
        &[68, 56, 44, 32, 20]
    } else {
        &[68, 66, 64, 62, 60, 56, 52, 48, 44, 40, 36, 32, 28, 24, 20]
    };
    for (id, node) in nodes.chunks_exact(3).enumerate() {
        if placed[id] {
            continue;
        }
        let i = id as i32;
        let mut done = false;
        let mut tries = 0;
        'search: for &size in sizes {
            let start = size / 2 + 26;
            for ring in 0..=10 {
                for k in 0..=ring {
                    let dx = start + k * 8;
                    let dy = start + (ring - k) * 8;
                    for q in 0..4 {
                        let x = node[1] + if (q ^ i) & 1 != 0 { dx } else { -dx };
                        let y = node[2] + if q & 2 != 0 { dy } else { -dy };
                        tries += 1;
                        if world.place([i, 0, x, y + size / 2, size, size, node[0]]) {
                            done = true;
                            break 'search;
                        }
                    }
                }
            }
        }
        retries += tries - 1;
        if !done {
            missing += 1;
        }
    }
    let mut sorted: Vec<[i32; 7]> = world
        .objects
        .chunks_exact(7)
        .map(|x| x.try_into().unwrap())
        .collect();
    sorted.sort_unstable_by_key(|o| o[0]);
    world.objects.clear();
    world.objects.extend(sorted.into_iter().flatten());
    for i in 0..count {
        let p = decor.next(lots.len() as i32 / 5) as usize * 5;
        let asset = if decor.next(3) == 0 {
            3
        } else {
            1 + lots[p + 4]
        };
        for j in 0..6 {
            let width = if asset == 3 { 16 } else { 32 } - if j >= 4 { 8 } else { 0 };
            let height = width + if asset == 3 { 4 } else { 8 };
            let x = lots[p] + decor.next(lots[p + 2]);
            let y = lots[p + 1] + decor.next(lots[p + 3]);
            if j > 0 {
                retries += 1;
            }
            if world.place([n + i, asset, x, y, width, height, -1]) {
                break;
            }
        }
    }
    let mut output = vec![
        n + count,
        retries,
        world.checks,
        missing,
        roads.len() as i32 / 5,
        lots.len() as i32 / 5,
        world.objects.len() as i32 / 7,
    ];
    output.extend([half, variant, accent]);
    output.extend(profile);
    output.extend(roads);
    output.extend(lots);
    output.extend(world.objects);
    Some(output)
}

// A single Worker owns one instance. JS fills the input between calls and
// copies the output before the next call. No raw pointers from the caller.
#[cfg(target_arch = "wasm32")]
mod abi {
    use std::cell::RefCell;
    thread_local! {
        static INPUT:RefCell<[i32; 5320]>=const { RefCell::new([0;5320]) };
        static OUTPUT:RefCell<Vec<i32>>=const { RefCell::new(Vec::new()) };
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn input_ptr() -> *mut i32 {
        INPUT.with_borrow_mut(|a| a.as_mut_ptr())
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn generate(len: usize) -> usize {
        let result = INPUT.with_borrow(|a| super::layout(a.get(..len)?));
        OUTPUT.with_borrow_mut(|out| {
            *out = result.unwrap_or_default();
            out.len()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn output_ptr() -> *const i32 {
        OUTPUT.with_borrow(|v| v.as_ptr())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn geometry() {
        assert!(hit([40, 40, 60, 60], [0, 100, 100, 0, 24]));
        assert!(!hit([1, 1, 12, 12], [0, 100, 100, 0, 24]));
        assert!(hit([0, 0, 100, 50], [0, 74, 100, 74, 24]));
        assert!(!hit([0, 0, 100, 50], [0, 75, 100, 75, 24]));
    }
    #[test]
    fn bounds_and_repeat() {
        let mut a = [1000, 600, 240, 1, 2, 3, 1, 0, 0, 120, 125, 0, 1, 500, 42];
        let first = layout(&a).unwrap();
        assert_eq!(first, layout(&a).unwrap());
        assert_eq!(first[3], 0);
        a[2] = 5001;
        assert!(layout(&a).is_none());
        assert!(layout(&a[..6]).is_none());
    }
}
