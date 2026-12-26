use super::*;
#[test]
fn capture_and_dpi() {
    let mut hits = Hits {
        rects: [0., 100.]
            .map(|x| HitRect {
                x,
                y: 10.,
                width: 40.,
                height: 40.,
            })
            .into(),
        pointer_capture_lock: false,
    };
    assert!(hits.accepts((20., 20.)) && hits.accepts((110., 20.)));
    assert!(!hits.accepts((50., 20.)));
    hits.rects.push(HitRect {
        x: 200.,
        y: 150.,
        width: 248.,
        height: 200.,
    });
    assert!(hits.accepts((447., 349.)) && !hits.accepts((448., 350.)));
    hits.pointer_capture_lock = true;
    assert!(hits.accepts((-900., 800.)));
    hits.pointer_capture_lock = false;
    assert!(!hits.accepts((-900., 800.)));
    for scale in [1., 1.25, 1.5] {
        let a = Area {
            x: -1500,
            y: 40,
            w: 1500,
            h: 900,
            scale,
        };
        let d = (100. * scale) as i32;
        assert_eq!(a.logical(-1500 + d, 40 + d), (100., 100.));
        assert_eq!(
            a.shelf(-1600, -1500 + d, 40 + d),
            Some(Shelf {
                left: 0.,
                right: 100.,
                top: 100.
            })
        );
        assert!(a.shelf(-1600, -500, 41).is_none() && a.shelf(20, 500, 300).is_none());
    }
}
#[cfg(windows)]
#[test]
fn auto_pause_hysteresis() {
    let mut s = 0;
    assert!(next_visibility(true, true, Some(true), &mut s) && s == 1);
    assert!(!next_visibility(true, true, Some(true), &mut s) && s == 0);
    assert!(!next_visibility(true, false, Some(false), &mut s));
    assert!(!next_visibility(true, true, Some(false), &mut s));
    assert!(!next_visibility(true, false, Some(false), &mut s));
    assert!(next_visibility(true, false, Some(false), &mut s) && s == 0);
}
