package migrations

import _ "embed"

//go:embed 增量/002_categories.sql
var Categories string

//go:embed 增量/003_tags.sql
var Tags string

//go:embed 增量/004_assistant.sql
var Assistant string
