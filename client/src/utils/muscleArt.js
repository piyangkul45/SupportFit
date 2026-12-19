// ภาพหุ่นกล้ามเนื้อของการ์ดหมวด (Exercise Library: MuscleCategorySelector, AI Planner Chat: BodyPartFilter)
//
// ชุดปัจจุบัน: public/muscles/<key>.webp เรนเดอร์จากร่างนักกีฬา 3D ของแอป (scripts/build-muscle-icons.mjs)
//   720×540 (4:3) พื้นโปร่งใส ครอปชิดตัวตามหมวด จึงต้องจางขอบด้วย mask ให้กลืนกับพื้นการ์ด
//
// เปลี่ยนเป็นภาพชุดใหม่ (3D / Realistic): วางไฟล์ <key>.webp ทั้ง 8 ไฟล์ใน public/images/muscles/
// แล้วเปลี่ยน MUSCLE_ART_DIR เป็น '/images/muscles' (ดูสเปกภาพใน public/images/muscles/README.md)
// ภาพชุดใหม่ที่มีขอบว่างรอบตัวพอแล้ว ปรับ zoom เป็น 1 และ mask เป็น 'none' ได้ใน MUSCLE_ART

export const MUSCLE_ART_DIR = '/muscles'
export const MUSCLE_ART_EXT = 'webp'
// ขนาดภาพจริง (ใส่ width/height ให้ <img> กันหน้าเว็บกระตุกตอนโหลด)
export const MUSCLE_ART_SIZE = { width: 720, height: 540 }

export const MUSCLE_ART_KEYS = ['all', 'chest', 'back', 'shoulders', 'arms', 'core', 'glutes', 'legs']

// จางขอบเป็นวงรี: กลางภาพทึบ ขอบที่ครอปชิดตัวค่อย ๆ หายไปในพื้นการ์ด (ไม่เห็นเส้นตัดสี่เหลี่ยม)
const SOFT_EDGE = 'radial-gradient(ellipse 68% 62% at 50% 50%, #000 48%, transparent 100%)'
// ร่างเต็มตัว 2 ร่างมีที่ว่างรอบตัวอยู่แล้ว จางแค่ขอบล่าง/บนเล็กน้อย
const LIGHT_EDGE = 'radial-gradient(ellipse 85% 82% at 50% 48%, #000 72%, transparent 100%)'

// fit / position: การจัดภาพในการ์ด ; zoom < 1 = ย่อภาพให้มีที่หายใจรอบตัว (ภาพที่ครอปชิด)
export const MUSCLE_ART = {
  all: { fit: 'contain', position: '50% 50%', zoom: 1, mask: LIGHT_EDGE },
  chest: { fit: 'contain', position: '50% 42%', zoom: 0.94, mask: SOFT_EDGE },
  back: { fit: 'contain', position: '50% 42%', zoom: 0.94, mask: SOFT_EDGE },
  shoulders: { fit: 'contain', position: '50% 40%', zoom: 0.94, mask: SOFT_EDGE },
  arms: { fit: 'contain', position: '50% 50%', zoom: 0.96, mask: SOFT_EDGE },
  core: { fit: 'contain', position: '50% 50%', zoom: 0.92, mask: SOFT_EDGE },
  glutes: { fit: 'contain', position: '50% 55%', zoom: 0.94, mask: SOFT_EDGE },
  legs: { fit: 'contain', position: '50% 58%', zoom: 0.94, mask: SOFT_EDGE },
}

export const muscleArtSrc = (key) => `${MUSCLE_ART_DIR}/${key || 'all'}.${MUSCLE_ART_EXT}`

// style ของ <img> ตามหมวด (key null = 'all')
export function muscleArtStyle(key) {
  const art = MUSCLE_ART[key || 'all'] || MUSCLE_ART.all
  const style = { objectFit: art.fit, objectPosition: art.position }
  if (art.zoom !== 1) style.transform = `scale(${art.zoom})`
  if (art.mask !== 'none') {
    style.maskImage = art.mask
    style.WebkitMaskImage = art.mask
  }
  return style
}
