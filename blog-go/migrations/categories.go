package migrations

import _ "embed"

//go:embed 002_categories.sql
var Categories string

//go:embed 003_tags.sql
var Tags string
