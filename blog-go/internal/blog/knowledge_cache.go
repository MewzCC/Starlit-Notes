package blog

import (
	"container/list"
	"hash/maphash"
	"sync"
)

// A document's Bloom filter can only rule it out. Verify every possible
// match against the real terms, including synonyms and all six fields.
var knowledgeSeed = maphash.MakeSeed()

type termFilter []uint64

func filterHash(word string) uint64 { return maphash.String(knowledgeSeed, word) }
func (f termFilter) add(h uint64) {
	step := h>>32 | 1
	for range 4 {
		f[(h>>6)%uint64(len(f))] |= 1 << (h & 63)
		h += step
	}
}
func (f termFilter) possible(keys []uint64) bool {
	if len(f) == 0 {
		return true
	}
next:
	for _, h := range keys {
		step := h>>32 | 1
		for range 4 {
			if f[(h>>6)%uint64(len(f))]&(1<<(h&63)) == 0 {
				continue next
			}
			h += step
		}
		return true
	}
	return false
}

// Mutable cache state belongs to one index generation. Readers may safely
// retain immutable passages if another request evicts their entry.
type passageCache struct {
	mu      sync.Mutex
	order   list.List
	entries map[string]*list.Element
	bytes   int64
}
type cachedPassages struct {
	doc    *knowledgeDoc
	chunks []passage
}

func (c *passageCache) get(id string, touch bool) []passage {
	c.mu.Lock()
	defer c.mu.Unlock()
	e := c.entries[id]
	if e == nil {
		return nil
	}
	if touch {
		c.order.MoveToFront(e)
	}
	return e.Value.(cachedPassages).chunks
}
func (c *passageCache) usage() (int64, int) {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.bytes, c.order.Len()
}
func (idx *knowledgeIndex) budget() int64 { return int64(idx.settings.CacheMiB) * mib }

// Warmup fills free space only. Only final sources of a live query may evict
// older entries, so broad queries don't replace the cache with every candidate.
func (idx *knowledgeIndex) admit(d *knowledgeDoc, chunks []passage, warmup bool) {
	if len(chunks) == 0 || d.cost > idx.budget() {
		return
	}
	c := &idx.cache
	c.mu.Lock()
	defer c.mu.Unlock()
	if e := c.entries[d.ID]; e != nil {
		if !warmup {
			c.order.MoveToFront(e)
		}
		return
	}
	for c.bytes+d.cost > idx.budget() {
		if warmup {
			return
		}
		victim := c.order.Remove(c.order.Back()).(cachedPassages)
		delete(c.entries, victim.doc.ID)
		c.bytes -= victim.doc.cost
	}
	if c.entries == nil {
		c.entries = make(map[string]*list.Element)
	}
	item := cachedPassages{d, chunks}
	if warmup {
		c.entries[d.ID] = c.order.PushBack(item)
	} else {
		c.entries[d.ID] = c.order.PushFront(item)
	}
	c.bytes += d.cost
}

// Preserve the hot set and recency on periodic sync, including after resizing.
func (idx *knowledgeIndex) inherit(prev *knowledgeIndex) {
	if prev == nil || prev.settings.Size != idx.settings.Size {
		return
	}
	prev.cache.mu.Lock()
	defer prev.cache.mu.Unlock()
	for e := prev.cache.order.Front(); e != nil; e = e.Next() {
		prior := e.Value.(cachedPassages)
		if d := idx.byID[prior.doc.ID]; d != nil && d.Public && d.sourceDoc == prior.doc.sourceDoc {
			idx.admit(d, prior.chunks, true)
		}
	}
}
