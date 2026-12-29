package migrations

import _ "embed"

//go:embed 增量/002_categories.sql
var Categories string

//go:embed 增量/003_tags.sql
var Tags string

//go:embed 增量/004_assistant.sql
var Assistant string

//go:embed 增量/005_assistant_personas.sql
var AssistantPersonas string

//go:embed 增量/006_image_assets.sql
var Images string

//go:embed 增量/007_daily_views.sql
var DailyViews string

//go:embed 增量/008_operation_logs.sql
var OperationLogs string
