import assert from 'node:assert/strict'
import { projects } from './projects.ts'
import { artworkDepth, collectionOffset, collectionRow, collectionWrapped, folders, projectIndexAfterArrow, projectsForView } from './projectBrowse.ts'

assert.equal(new Set(projects.map(project => project.id)).size, projects.length, 'Project IDs must be unique')
for (const project of projects) {
  assert.equal(URL.parse(project.source)?.origin, 'https://github.com')
  assert.ok(URL.parse(project.source)?.pathname.startsWith('/1xterminal/'))
  if (project.demo) assert.equal(URL.parse(project.demo)?.protocol, 'https:')
  assert.ok(project.summary && project.highlights.length && project.stack.length)
  assert.ok(project.contribution && project.decision && project.screenshots.length === 2)
  assert.equal(new Set(project.screenshots.map(shot => shot.id)).size, project.screenshots.length)
  assert.ok(Number.isFinite(Date.parse(project.updated)))
}
assert.deepEqual(collectionRow(-2), { y: -2, distance: 2 })
for (let folder = 0; folder < folders.length; folder++) {
  assert.equal(collectionOffset(folder, folder), 0)
  assert.deepEqual(folders.map((_, index) => collectionOffset(index, folder)).sort(), [-1, -2, 0, 1])
  const collection = projectsForView('collection', folder)
  assert.ok(collection.length)
  assert.ok(collection.every(project => folder === 1 ? project.featured : folder === 2 ? project.kind.includes('Web') : true))
  const recent = projectsForView('updated', folder)
  const named = projectsForView('name', folder)
  assert.deepEqual(new Set(recent), new Set(collection), 'Sorting preserves collection')
  assert.deepEqual(new Set(named), new Set(collection))
  assert.ok(recent.every((project, index) => index === 0 || recent[index - 1].updated >= project.updated))
  assert.ok(named.every((project, index) => index === 0 || named[index - 1].name.localeCompare(project.name) <= 0))
}
assert.equal(projectIndexAfterArrow(0, 5, 'ArrowRight'), 1)
assert.equal(projectIndexAfterArrow(4, 5, 'ArrowRight'), 4)
assert.equal(projectIndexAfterArrow(0, 5, 'ArrowLeft'), 0)
assert.equal(projectIndexAfterArrow(3, 5, 'ArrowLeft'), 2)
assert.equal(projectIndexAfterArrow(0, 0, 'ArrowRight'), 0)
for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
  for (let count = 1; count <= 12; count++) {
    for (let index = -1; index <= count; index++) {
      const next = projectIndexAfterArrow(index, count, key)
      assert.ok(next >= 0 && next < count, 'Rail navigation stays inside results')
    }
  }
}
assert.deepEqual([artworkDepth(1).dim, artworkDepth(2).dim], [.3, .45], 'Upcoming covers retain readable artwork')
assert.deepEqual([artworkDepth(-1).dim, artworkDepth(-2).dim], [.92, .97], 'Passed covers keep their dark recession')
const focal = artworkDepth(0)
assert.deepEqual([focal.x, focal.scale, focal.opacity, focal.dim], [0, 1, 1, 0])
for (let offset = -6; offset <= 6; offset++) {
  if (offset === 0) continue
  const depth = artworkDepth(offset)
  const nearer = artworkDepth(offset - Math.sign(offset))
  assert.ok((depth.scale < nearer.scale || depth.opacity === 0) && depth.opacity <= nearer.opacity && depth.dim >= nearer.dim, 'Covers recede with distance, then saturate offscreen')
  assert.ok(Math.sign(depth.x) === Math.sign(offset) && Math.abs(depth.x) >= Math.abs(nearer.x) || depth.opacity === 0, 'Neighbours stay on their side')
  assert.ok(depth.layer < focal.layer, 'Selected cover stays in front')
  assert.ok(Math.abs(depth.x) - depth.scale / 2 > .5 || depth.opacity === 0, 'Neighbours never overlap the selected cover')
}
assert.ok(artworkDepth(-1).opacity < artworkDepth(1).opacity, 'Passed covers recede faster than upcoming ones')
assert.deepEqual(folders.map((_, index) => collectionWrapped(index, 0, 1)), [false, false, true, false], 'Only the seam row wraps')
assert.deepEqual(folders.map((_, index) => collectionWrapped(index, 1, 0)), [false, false, true, false])
assert.ok(folders.every((_, index) => !collectionWrapped(index, 2, 2)))
console.log('Project catalog, sorting, bounded rail navigation, collection arc, wrap, and artwork depth check passed.')
