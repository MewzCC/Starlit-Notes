package blog

import (
	"os"
	"runtime/metrics"
	"strconv"
	"strings"
	"time"
	"unsafe"

	"gorm.io/gorm"
)

// Cache accounting covers the backing arrays and string payloads retained by
// passages. The directory, allocator rounding and work in progress are separate.
const mib = 1 << 20

type indexedTerm struct {
	word   string
	counts [6]uint16
}

func (idx *knowledgeIndex) prepare(db *gorm.DB, d *knowledgeDoc) error {
	// Includes the ordered pointer, directory map entry and per-document metadata.
	idx.directoryBytes += int64(unsafe.Sizeof(knowledgeDoc{})) + 48 + int64(len(d.ID)+len(d.Title)+len(d.Category)+len(d.Tags)+len(d.Summary)+len(d.Cover)+len(d.Revision)+len(d.Kind))
	if !d.Public {
		return nil
	}
	used, _ := idx.cache.usage()
	remaining := idx.budget() - used
	fresh := d.filter == nil
	if fresh || d.cost <= remaining && idx.cache.get(d.ID, false) == nil {
		body, err := sourceBody(db, d.sourceDoc)
		if err != nil {
			return err
		}
		chunks := splitKnowledge(body, idx.settings.Size)
		if fresh {
			// At most 8 KiB per document. Saturation costs extra reads, never lost hits.
			d.filter = make(termFilter, min(1024, max(32, len(body)/12)))
			d.Count = len(chunks)
		}
		cost := int64(cap(chunks)) * int64(unsafe.Sizeof(passage{}))
		for i := range chunks {
			p := &chunks[i]
			p.index(d.sourceDoc)
			if fresh {
				d.length += p.length
				cost += int64(len(p.Text)+len(p.Heading)) + int64(cap(p.terms))*int64(unsafe.Sizeof(indexedTerm{}))
				for _, term := range p.terms {
					d.filter.add(filterHash(term.word))
					cost += int64(len(term.word))
				}
				if cost > remaining {
					p.terms = nil
				}
			}
		}
		if fresh {
			d.cost = cost
		}
		idx.admit(d, chunks, true)
	}
	idx.directoryBytes += int64(len(d.filter)) * 8
	idx.publicDocs++
	idx.count += d.Count
	idx.avg += float64(d.length)
	idx.fullBytes += d.cost
	return nil
}

type knowledgeMemory struct {
	BodyReads      uint64    `json:"bodyReads"`
	Sampled        time.Time `json:"sampled"`
	CacheBytes     int64     `json:"cacheBytes"`
	LimitBytes     int64     `json:"limitBytes"`
	FullBytes      int64     `json:"fullBytes"`
	DirectoryBytes int64     `json:"directoryBytes"`
	CachedDocs     int       `json:"cachedDocs"`
	ColdDocs       int       `json:"coldDocs"`
	HeapBytes      uint64    `json:"heapBytes"`
	RuntimeBytes   uint64    `json:"runtimeBytes"`
	RSSBytes       uint64    `json:"rssBytes,omitempty"`
}

// Linux exposes process RSS, not the memory of the entire Docker container.
// On other hosts the UI explicitly labels the Go runtime estimate.
func processRSS() uint64 {
	data, err := os.ReadFile("/proc/self/status")
	if err != nil {
		return 0
	}
	for _, line := range strings.Split(string(data), "\n") {
		if rest, ok := strings.CutPrefix(line, "VmRSS:"); ok {
			parts := strings.Fields(rest)
			if len(parts) == 2 && parts[1] == "kB" {
				kb, _ := strconv.ParseUint(parts[0], 10, 64)
				return kb * 1024
			}
		}
	}
	return 0
}

func (idx *knowledgeIndex) memory() knowledgeMemory {
	samples := []metrics.Sample{{Name: "/memory/classes/heap/objects:bytes"}, {Name: "/memory/classes/total:bytes"}, {Name: "/memory/classes/heap/released:bytes"}}
	metrics.Read(samples)
	used, cached := idx.cache.usage()
	return knowledgeMemory{
		BodyReads: idx.bodyReads.Load(), Sampled: now(), CacheBytes: used, LimitBytes: idx.budget(),
		FullBytes: idx.fullBytes, DirectoryBytes: idx.directoryBytes, CachedDocs: cached, ColdDocs: idx.publicDocs - cached,
		HeapBytes: samples[0].Value.Uint64(), RuntimeBytes: samples[1].Value.Uint64() - samples[2].Value.Uint64(), RSSBytes: processRSS(),
	}
}

func kbMemory(r *request) (any, error) {
	idx := r.kb.current.Load()
	if idx == nil {
		return nil, fail(503, "索引尚未就绪")
	}
	return idx.memory(), nil
}
