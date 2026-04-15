# Product Template Authoring Guide

## 1. Overview

A **Product Template** is a reusable blueprint for a print product. It defines the components (cover, text block, inserts), the production operations (printing, folding, binding), and the dependency graph between them. Templates follow a draft/publish lifecycle: edits are saved as drafts, and only explicitly published versions can be instantiated into real print jobs.

Templates are the foundation for:
- **Catalogue products** -- define once, instantiate many times with consistent structure.
- **Web2Print** -- expose customer-facing options (paper, size, optional finishing) via `configSchema`.
- **Reproducibility** -- every published version is an immutable snapshot for audit trail.

## 2. Quick Start

### Step 1: Create a template

```graphql
mutation {
  upsertProductTemplate(input: {
    name: "A5 Flyer 4/4"
    sku: "FLY-A5-44"
    category: "flyers"
    tags: ["a5", "4/4", "flatwork"]
    components: [{
      localId: "main", kind: MAIN, name: "Flyer Sheet", defaultQuantity: 1000
      minQuantity: 100, maxQuantity: 10000, quantityStep: 100
      colors: {
        front: { colors: [
          { name: "Cyan",    colorType: PROCESS, colorSpace: "CMYK", values: [1,0,0,0] }
          { name: "Magenta", colorType: PROCESS, colorSpace: "CMYK", values: [0,1,0,0] }
          { name: "Yellow",  colorType: PROCESS, colorSpace: "CMYK", values: [0,0,1,0] }
          { name: "Black",   colorType: PROCESS, colorSpace: "CMYK", values: [0,0,0,1] }
        ]}
        back: { colors: [ /* same 4/4 CMYK as front */ ]}
      }
      layout: { unit: MM, substrate: { width: 148, height: 210 }, bleed: { top: 3, right: 3, bottom: 3, left: 3 } }
    }]
    operations: [
      { localId: "print", componentLocalId: "main", kind: PRINTING, name: "Print Flyer" }
      { localId: "cut", componentLocalId: "main", kind: CUTTING, name: "Trim to Size", dependsOn: ["print"] }
    ]
  }) {
    productTemplate { id status version }
    errors { path message }
  }
}
```

### Step 2: Publish

```graphql
mutation {
  publishProductTemplate(input: { id: "ptl_01JAXYZ..." }) {
    productTemplate { id status publishedVersion }
    version
    errors { path message }
  }
}
```

### Step 3: Instantiate into a job

`instantiateProductTemplate` always creates a **new** job from the template's latest published version. You can optionally name it via `jobName`; if omitted, the job is named after the template. There is no way to attach an instantiation to a pre-existing job.

```graphql
mutation {
  instantiateProductTemplate(input: {
    templateId: "ptl_01JAXYZ..."
    jobName: "Spring Catalogue Run"
    quantityOverride: 5000
  }) {
    job { id name }
    components { id name kind quantity }
    operationCount
    templateVersion
    errors { path message }
  }
}
```

## 3. Template Structure

### Components

Each component represents a physical part of the finished product (a cover, a text block, an insert). Components are defined in the `components` array with these fields:

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `localId` | String | Yes | Stable ID, unique within the template. Referenced by operations. |
| `kind` | ComponentKind | Yes | `CONTENT`, `COVER`, `INSERT`, `MAIN`, `TEXT`, `DUST_JACKET`, `ENDPAPER`, `OUTSERT`, or `OTHER` |
| `name` | String | Yes | Display name |
| `defaultQuantity` | Int | No | Defaults to 1 |
| `minQuantity` | Int | No | Minimum order quantity (for storefront validation) |
| `maxQuantity` | Int | No | Maximum order quantity (for storefront validation) |
| `quantityStep` | Int | No | Quantity increment step (e.g. 50 means quantity must be a multiple of 50) |
| `totalPages` | Int | No | Expected page count for the component (e.g. 64 for a text block) |
| `material` | String | No | Substrate/paper code. Typically set by the `MATERIAL` config dimension at instantiation. |
| `sides` | PrintSides | No | `ONE_SIDED`, `TWO_SIDED_HEAD_TO_HEAD`, `TWO_SIDED_HEAD_TO_FOOT` |
| `spreadType` | SpreadType | No | `SINGLE_PAGE`, `READER_SPREAD`, `PRINTER_SPREAD` |
| `finishedDimensions` | LayoutDimensionInput | No | Final trimmed `{width, height}` |
| `colors` | ComponentColorInfoInput | No | Front/back color specs |
| `layout` | ComponentLayoutInput | No | Substrate size, trim box, bleed |
| `finishing` | FinishingSpecInput | No | Varnish, die, foil, emboss defaults |

### Operations

Operations are production steps. They live in a top-level `operations` array (not nested under components) so that cross-component dependencies are possible.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `localId` | String | Yes | Unique across all operations in the template |
| `componentLocalId` | String | No | Links to a component. Null for job-level operations. |
| `kind` | OperationKind | Yes | e.g. `PRINTING`, `FOLDING`, `BINDING`, `CUTTING`, `LAMINATING` |
| `name` | String | Yes | Display name |
| `defaultParameters` | String | No | JSON string validated against the kind's parameter schema |
| `dependsOn` | [String] | No | LocalIDs of predecessor operations (DAG edges) |

### Dependency Graph

Operations form a directed acyclic graph via `dependsOn`. The system validates:
- All `dependsOn` entries reference existing operation localIds.
- No operation depends on itself.
- No cycles exist (verified with Kahn's algorithm).

At instantiation, `dependsOn` edges become `OperationEdge` records in the job.

## 4. Operation Parameters

When an operation has a known kind, its `defaultParameters` JSON is validated against the corresponding schema. Kinds without a registered schema accept any (or no) parameters.

### Binding

Applies to: `BINDING`, `PERFECT_BINDING`, `SADDLE_STITCHING`, `SPIRAL_BINDING`, `RING_BINDING`, `COMB_BINDING`, `STRIP_BINDING`

| Field | Type | Required | Values |
|-------|------|----------|--------|
| `bindingStyle` | string | **Yes** | `perfect_bound`, `saddle_stitched`, `case_bound`, `wire_bound`, `spiral_bound`, `comb_bound`, `strip_bound`, `coptic`, `long_stitch`, `japanese` |
| `coverStyle` | string | No | `drawn_on`, `square_back`, `rounded_back`, `french_grooved` |
| `spineWidthMm` | number | No | >= 0 |
| `endpapers` | boolean | No | |
| `headBand` | boolean | No | |
| `glueType` | string | No | `pva`, `hotmelt`, `pur` |
| `spineNotching` | boolean | No | |

### Folding

| Field | Type | Required | Values |
|-------|------|----------|--------|
| `foldType` | string | **Yes** | `half`, `letter`, `z_fold`, `gate`, `gate_open`, `accordion`, `roll`, `french`, `map`, `cross` |
| `numberOfFolds` | integer | No | >= 1 |
| `grainParallel` | boolean | No | |

### Cutting / Precutting

No required fields. Optional: `cutProgramReference` (string), `numberOfCuts` (integer, >= 1), `trimAllowanceMm` (number).

### Laminating

| Field | Type | Required | Values |
|-------|------|----------|--------|
| `filmType` | string | **Yes** | `gloss`, `matte`, `soft_touch`, `velvet`, `satin`, `anti_scratch`, `uv` |
| `side` | string | No | `front`, `back`, `both` |
| `filmThicknessMicron` | number | No | |

### Foil Stamping

| Field | Type | Required | Values |
|-------|------|----------|--------|
| `foilType` | string | **Yes** | `gloss_gold`, `matte_gold`, `gloss_silver`, `matte_silver`, `holographic`, `pigment`, `clear`, `custom` |
| `foilSupplierCode` | string | No | |
| `dieReference` | string | No | |

### Printing

No required fields. Optional: `printingProcess` (`offset`, `digital`, `inkjet`, `flexo`, `gravure`, `screen`), `perfecting` (boolean), `proofRequired` (`none`, `digital`, `contract`, `press`).

### Embossing / Debossing

No required fields. Optional: `embossStyle` (`blind`, `registered`, `combination`, `sculptured`), `depthMm` (number, >= 0), `dieReference` (string).

## 5. Configurable Templates

For Web2Print or catalogue ordering, templates can expose customer-facing options through `configSchema` -- a JSON Schema (draft-07) object with vendor extensions.

### How it works

Each property in `configSchema.properties` must declare:

- **`x-dimension`** (required) -- one of the seven semantic dimension types.
- **`x-applies-to`** (required) -- array of localIds identifying which components or operations are affected.

At instantiation, the customer passes a `config` object. The `ConfigResolver` maps each selection to the appropriate component/operation fields before creating records.

### Dimension Types

| Dimension | Property type | Targets | Effect | Extra constraints |
|-----------|--------------|---------|--------|-------------------|
| `MATERIAL` | `string` + `enum` | Component localIds | Sets `MATERIAL` field on affected components (written to `extensions.material` at instantiation) | `enum` required |
| `FINISHED_SIZE` | `string` + `enum` | Component localIds | Sets layout size | `x-enum-values` required with `{width, height, unit}` per value |
| `OPTIONAL_COMPONENT` | `boolean` | Component localIds | Excludes component when false | `type` must be `"boolean"` |
| `OPTIONAL_FINISHING` | `boolean` | Operation localIds | Excludes operation when false | `type` must be `"boolean"` |
| `BINDING_METHOD` | `string` | Operation localIds | Sets `bindingStyle` param | -- |
| `COLOR_SPEC` | `string` | Component localIds | Sets color spec | -- |
| `PAGE_COUNT` | `integer` | Component localIds | Sets `totalPages` on affected components (written to `extensions.totalPages`) | `type` must be `"integer"`. Supports `minimum`, `maximum`, `multipleOf` for client-side validation. |

### Vendor Extensions

Beyond the required `x-dimension` and `x-applies-to`, configSchema properties support these annotations:

| Extension | Used with | Description |
|-----------|-----------|-------------|
| `x-enum-labels` | `MATERIAL`, `FINISHED_SIZE`, `BINDING_METHOD`, `COLOR_SPEC` | Object mapping enum values to human-readable display names. Always provide this for storefront UIs. |
| `x-enum-values` | `FINISHED_SIZE` | Object mapping enum values to `{width, height, unit}` dimension objects. Required for `FINISHED_SIZE`. |

### Example: Hardcover Book with Options

```graphql
mutation {
  upsertProductTemplate(input: {
    name: "Hardcover Photo Book"
    sku: "HC-PHOTO"
    category: "books"
    components: [
      { localId: "text", kind: TEXT, name: "Text Block", defaultQuantity: 1, totalPages: 64 }
      { localId: "cover", kind: COVER, name: "Case Cover", defaultQuantity: 1 }
      { localId: "endpapers", kind: INSERT, name: "Endpapers", defaultQuantity: 1 }
      { localId: "dustjacket", kind: OUTSERT, name: "Dust Jacket", defaultQuantity: 1 }
    ]
    operations: [
      { localId: "print_text", componentLocalId: "text", kind: PRINTING, name: "Print Text Block" }
      { localId: "print_cover", componentLocalId: "cover", kind: PRINTING, name: "Print Cover" }
      { localId: "print_dj", componentLocalId: "dustjacket", kind: PRINTING, name: "Print Dust Jacket" }
      { localId: "lam_dj", componentLocalId: "dustjacket", kind: LAMINATING, name: "Laminate Dust Jacket",
        defaultParameters: "{\"filmType\":\"matte\",\"side\":\"front\"}", dependsOn: ["print_dj"] }
      { localId: "fold_text", componentLocalId: "text", kind: FOLDING, name: "Fold Signatures",
        defaultParameters: "{\"foldType\":\"french\"}", dependsOn: ["print_text"] }
      { localId: "sew", componentLocalId: "text", kind: SEWING, name: "Sew Signatures", dependsOn: ["fold_text"] }
      { localId: "case_make", componentLocalId: "cover", kind: CASE_MAKING, name: "Make Case", dependsOn: ["print_cover"] }
      { localId: "case_in", kind: CASING_IN, name: "Case In", dependsOn: ["sew", "case_make"] }
      { localId: "trim", kind: CUTTING, name: "Three-Knife Trim", dependsOn: ["case_in"] }
    ]
    configSchema: """
    {
      "type": "object",
      "properties": {
        "paper": {
          "type": "string",
          "title": "Paper Stock",
          "enum": ["premium_matte_150", "silk_170", "gloss_130"],
          "x-dimension": "MATERIAL",
          "x-applies-to": ["text"],
          "x-enum-labels": {
            "premium_matte_150": "Premium Matte 150gsm",
            "silk_170": "Silk 170gsm",
            "gloss_130": "Gloss 130gsm"
          }
        },
        "size": {
          "type": "string",
          "title": "Book Size",
          "enum": ["a5", "a4", "square_200"],
          "x-dimension": "FINISHED_SIZE",
          "x-applies-to": ["text", "cover", "endpapers", "dustjacket"],
          "x-enum-labels": {
            "a5": "A5 (148 x 210 mm)",
            "a4": "A4 (210 x 297 mm)",
            "square_200": "Square (200 x 200 mm)"
          },
          "x-enum-values": {
            "a5":         { "width": 148, "height": 210, "unit": "mm" },
            "a4":         { "width": 210, "height": 297, "unit": "mm" },
            "square_200": { "width": 200, "height": 200, "unit": "mm" }
          }
        },
        "dustJacket": {
          "type": "boolean",
          "title": "Include Dust Jacket",
          "default": true,
          "x-dimension": "OPTIONAL_COMPONENT",
          "x-applies-to": ["dustjacket"]
        },
        "lamination": {
          "type": "boolean",
          "title": "Laminate Dust Jacket",
          "default": true,
          "x-dimension": "OPTIONAL_FINISHING",
          "x-applies-to": ["lam_dj"]
        },
        "pages": {
          "type": "integer",
          "title": "Number of Pages",
          "minimum": 8,
          "maximum": 400,
          "multipleOf": 4,
          "x-dimension": "PAGE_COUNT",
          "x-applies-to": ["text"]
        }
      }
    }
    """
  }) {
    productTemplate { id version status }
    errors { path message }
  }
}
```

## 6. Building a Product Page

This section describes the workflow for web developers building a storefront product page from a published template.

### Step 1: Fetch the template

```graphql
query {
  getProductTemplate(id: "ptl_01JAXYZ...") {
    id name sku status publishedVersion
    configSchema
    components { localId kind name defaultQuantity minQuantity maxQuantity quantityStep totalPages material }
    operations { localId kind name componentLocalId dependsOn defaultParameters }
  }
}
```

The `configSchema` field is a JSON object (returned as `AnyCodable`). Parse it on the client to drive your product page UI.

### Step 2: Parse configSchema into UI widgets

Each property in `configSchema.properties` has an `x-dimension` that tells you what kind of widget to render:

| `x-dimension` | Widget | Data source |
|----------------|--------|-------------|
| `MATERIAL` | Dropdown / select | `enum` values, `x-enum-labels` for display names |
| `FINISHED_SIZE` | Dropdown / select | `enum` values, `x-enum-labels` for display names, `x-enum-values` for dimensions |
| `BINDING_METHOD` | Dropdown / select | `enum` values, `x-enum-labels` for display names |
| `COLOR_SPEC` | Dropdown / select | `enum` values, `x-enum-labels` for display names |
| `OPTIONAL_COMPONENT` | Checkbox / toggle | `title` for label, `default` for initial state |
| `OPTIONAL_FINISHING` | Checkbox / toggle | `title` for label, `default` for initial state |
| `PAGE_COUNT` | Number input / stepper | `minimum`, `maximum`, `multipleOf` for constraints |

Example: parsing a `MATERIAL` property from the configSchema:

```json
{
  "paper": {
    "type": "string",
    "title": "Paper Stock",
    "enum": ["premium_matte_150", "silk_170", "gloss_130"],
    "x-dimension": "MATERIAL",
    "x-applies-to": ["text"],
    "x-enum-labels": {
      "premium_matte_150": "Premium Matte 150gsm",
      "silk_170": "Silk 170gsm",
      "gloss_130": "Gloss 130gsm"
    }
  }
}
```

Render a `<select>` with three options. Use the `enum` array for option values and `x-enum-labels` for the text shown to the customer. If `x-enum-labels` is absent, fall back to the raw enum value.

For `FINISHED_SIZE` dimensions, `x-enum-values` provides the physical dimensions so you can display them alongside the label:

```json
{
  "x-enum-labels": {
    "a5": "A5 Portrait",
    "a4": "A4 Portrait"
  },
  "x-enum-values": {
    "a5": { "width": 148, "height": 210, "unit": "mm" },
    "a4": { "width": 210, "height": 297, "unit": "mm" }
  }
}
```

### Step 3: Build the quantity selector

Read `minQuantity`, `maxQuantity`, and `quantityStep` from each component to constrain the quantity input:

```typescript
// Example: component has minQuantity: 100, maxQuantity: 10000, quantityStep: 100
<input type="number" min={component.minQuantity} max={component.maxQuantity} step={component.quantityStep} />
```

If these fields are `null`, the quantity is unconstrained (any value >= 1 is accepted).

### Step 4: Collect selections and instantiate

Gather the customer's choices into a `config` JSON object whose keys match the configSchema property names, then call `instantiateProductTemplate`:

```graphql
mutation {
  instantiateProductTemplate(input: {
    templateId: "ptl_01JAXYZ..."
    jobName: "Customer Order #1234"
    quantityOverride: 500
    config: { paper: "silk_170", size: "a4", dustJacket: true, lamination: true }
  }) {
    job { id name }
    components { id name kind quantity }
    operationCount
    templateVersion
    errors { path message }
  }
}
```

The `config` argument is a GraphQL `JSON` scalar — pass it as an inline object literal, not a string. It is validated against the template's `configSchema`; invalid or missing required values produce errors in the response.

## 7. Lifecycle and Versioning

### States

| Status | Meaning |
|--------|---------|
| `DRAFT` | Template has unpublished changes. Cannot be instantiated. |
| `PUBLISHED` | Current version is published. Can be instantiated. |

Every `upsertProductTemplate` call increments `version` and resets `status` to `DRAFT`, even if the template was previously published. This ensures that edits must be explicitly published before they affect new instantiations.

> **Known quirk**: `version` advances on *every* upsert, including repeated draft saves. So a template that has been saved 10 times but never published will read `version: 10, publishedVersion: null`. The `product_template_versions` table only stores *published* snapshots, so the interim version numbers have no persisted record. Treat `publishedVersion` as the only number that matters for reproducibility. (A planned fix will pin `version` so it only advances when a published template is edited or re-published.)

### Version History

Publishing creates an immutable `ProductTemplateVersion` snapshot.

- **`listProductTemplateVersions(templateId)`** -- returns all published versions for a template. Each record includes `id`, `productTemplateId`, `version`, `publishedBy`, `createdAt`, and a `snapshot` containing the frozen template data.
- **`getProductTemplateVersion(templateId, version)`** -- fetches a specific published version's snapshot.

The `snapshot` is a `ProductTemplateVersionSnapshot` and exposes `name`, `description`, `sku`, `isActive`, `tags`, `category`, plus the print-specific `components`, `operations`, and `configSchema`. Use it to inspect exactly what was published at a given version:

```graphql
query {
  listProductTemplateVersions(templateId: "ptl_01JAXYZ...") {
    version
    createdAt
    publishedBy
    snapshot {
      name
      sku
      configSchema
      components { localId kind name defaultQuantity material totalPages }
      operations { localId kind name componentLocalId dependsOn defaultParameters }
    }
  }
}
```

> **Note**: today, `instantiateProductTemplate` always uses the *latest* published version. There is no input field to pin instantiation to a specific historical version — if you need that for reproducing old orders, file an issue.

## 8. Instantiation

### What Gets Created

When you call `instantiateProductTemplate`, the system:

1. Loads the **latest published version** snapshot.
2. If `configSchema` exists, validates `config` against it and resolves dimensions (filtering components, adjusting parameters, setting `MATERIAL` on components).
3. Creates **Component** records in the target job (one per surviving template component). The `MATERIAL` field is written to `component.extensions.material`, and `totalPages` is written to `component.extensions.totalPages`.
4. Creates **Operation** records with resolved parameters.
5. Creates **OperationEdge** records from the `dependsOn` graph.
6. Stamps `source_template_id` and `source_template_version` on the job for traceability.

### With Config

Pass `config` as a JSON string matching the template's `configSchema`. For example, with the hardcover book template above, setting `"dustJacket": false` excludes the dust jacket component and all its operations (`print_dj`, `lam_dj`).

```graphql
mutation {
  instantiateProductTemplate(input: {
    templateId: "ptl_01JAXYZ..."
    jobName: "Hardcover Order"
    quantityOverride: 500
    config: { paper: "silk_170", size: "a4", dustJacket: false }
  }) {
    job { id name }
    components { id name kind }
    operationCount
    templateVersion
    errors { path message }
  }
}
```

When this config is applied, the `MATERIAL` dimension sets `spec.material = "silk_170"` on the text block component. At instantiation this value is written to `component.extensions.material`, making it available downstream for planning and pricing.

The response payload returns `components` (created records), `operationCount`, `templateVersion` (the published version used), and `errors`.

## 9. ConfigSchema JSON Schema Reference

The `configSchema` field on a product template must conform to the following structure. This is a JSON Schema (draft-07) object with vendor extensions.

### Top-level structure

```json
{
  "type": "object",
  "properties": {
    "<propertyName>": {
      "type": "string | boolean | integer",
      "title": "Human-readable label",
      "enum": ["value1", "value2"],
      "default": "value1 | true | false | 64",
      "x-dimension": "MATERIAL | FINISHED_SIZE | OPTIONAL_COMPONENT | OPTIONAL_FINISHING | BINDING_METHOD | COLOR_SPEC | PAGE_COUNT",
      "x-applies-to": ["componentOrOperationLocalId"],
      "x-enum-labels": { "value1": "Display Name 1", "value2": "Display Name 2" },
      "x-enum-values": { "value1": { "width": 148, "height": 210, "unit": "mm" } }
    }
  }
}
```

### Property schema by dimension

**`MATERIAL`** -- string enum selecting a substrate code.

```json
{
  "type": "string",
  "title": "Paper Stock",
  "enum": ["coated_150gsm", "uncoated_120gsm"],
  "x-dimension": "MATERIAL",
  "x-applies-to": ["text"],
  "x-enum-labels": {
    "coated_150gsm": "Coated 150gsm",
    "uncoated_120gsm": "Uncoated 120gsm"
  }
}
```

**`FINISHED_SIZE`** -- string enum selecting a physical size. Requires `x-enum-values`.

```json
{
  "type": "string",
  "title": "Finished Size",
  "enum": ["a5", "a4"],
  "x-dimension": "FINISHED_SIZE",
  "x-applies-to": ["text", "cover"],
  "x-enum-labels": { "a5": "A5 (148 x 210 mm)", "a4": "A4 (210 x 297 mm)" },
  "x-enum-values": {
    "a5": { "width": 148, "height": 210, "unit": "mm" },
    "a4": { "width": 210, "height": 297, "unit": "mm" }
  }
}
```

**`OPTIONAL_COMPONENT`** -- boolean toggling inclusion of a component.

```json
{
  "type": "boolean",
  "title": "Include Dust Jacket",
  "default": true,
  "x-dimension": "OPTIONAL_COMPONENT",
  "x-applies-to": ["dustjacket"]
}
```

**`OPTIONAL_FINISHING`** -- boolean toggling inclusion of an operation.

```json
{
  "type": "boolean",
  "title": "Add Lamination",
  "default": false,
  "x-dimension": "OPTIONAL_FINISHING",
  "x-applies-to": ["lam"]
}
```

**`BINDING_METHOD`** -- string enum selecting a binding style.

```json
{
  "type": "string",
  "title": "Binding",
  "enum": ["perfect_bound", "saddle_stitched"],
  "x-dimension": "BINDING_METHOD",
  "x-applies-to": ["bind"],
  "x-enum-labels": {
    "perfect_bound": "Perfect Bound",
    "saddle_stitched": "Saddle Stitched"
  }
}
```

**`COLOR_SPEC`** -- string enum selecting a color specification.

```json
{
  "type": "string",
  "title": "Color",
  "enum": ["4_4_cmyk", "1_1_black"],
  "x-dimension": "COLOR_SPEC",
  "x-applies-to": ["text"],
  "x-enum-labels": {
    "4_4_cmyk": "Full Color (4/4 CMYK)",
    "1_1_black": "Black & White (1/1)"
  }
}
```

**`PAGE_COUNT`** -- integer input for the number of pages. Customer provides the value; written to `extensions.totalPages` on affected components. The `totalPages` field on the component spec serves as the default.

```json
{
  "type": "integer",
  "title": "Number of Pages",
  "minimum": 8,
  "maximum": 400,
  "multipleOf": 4,
  "x-dimension": "PAGE_COUNT",
  "x-applies-to": ["text"]
}
```

### Template input structure

The complete `upsertProductTemplate` input conforms to this shape:

```json
{
  "name": "string (required)",
  "sku": "string (optional)",
  "category": "string (optional)",
  "tags": ["string"],
  "isActive": "boolean (default true)",
  "components": [
    {
      "localId": "string (required)",
      "kind": "ComponentKind (required)",
      "name": "string (required)",
      "defaultQuantity": "int (default 1)",
      "minQuantity": "int (optional)",
      "maxQuantity": "int (optional)",
      "quantityStep": "int (optional)",
      "totalPages": "int (optional)",
      "material": "string (optional)",
      "sides": "PrintSides enum (optional)",
      "spreadType": "SpreadType enum (optional)",
      "finishedDimensions": "LayoutDimensionInput (optional)",
      "colors": "ComponentColorInfoInput (optional)",
      "layout": "ComponentLayoutInput (optional)",
      "finishing": "FinishingSpecInput (optional)"
    }
  ],
  "operations": [
    {
      "localId": "string (required)",
      "componentLocalId": "string (optional)",
      "kind": "OperationKind (required)",
      "name": "string (required)",
      "defaultParameters": "JSON string (optional)",
      "dependsOn": ["string"]
    }
  ],
  "configSchema": "JSON string (optional, must be valid JSON Schema draft-07 with x-dimension extensions)"
}
```

## 10. Discovery

Templates support free-form `tags` (string array) and a `category` (string) for organisation. The `listProductTemplates` query accepts filters: `sku` (exact), `isActive` (boolean), `category` (exact), and `status` (`"DRAFT"` or `"PUBLISHED"`). Set `isActive: false` to hide a template without deleting it.

## 11. Validation Reference

All validations run on both save (`upsertProductTemplate`) and publish (`publishProductTemplate`).

### Template-Level

| Path | Condition | Message |
|------|-----------|---------|
| `name` | Empty or whitespace-only | "is required" |
| `sku` | Present but blank | "must not be blank when provided" |
| `id` | Update targets non-existent template | "product template not found" |

### Component Validation

| Path | Condition | Message |
|------|-----------|---------|
| `components` | Duplicate `localId` values | "duplicate localId '{id}'" |
| `components[i].defaultQuantity` | Less than 1 | "must be at least 1" |

### Operation Validation

| Path | Condition | Message |
|------|-----------|---------|
| `operations` | Duplicate `localId` values | "duplicate localId '{id}'" |
| `operations[i].componentLocalId` | References non-existent component | "references unknown component localId '{id}'" |
| `operations[i].dependsOn` | References non-existent operation | "references unknown operation localId '{id}'" |
| `operations[i].dependsOn` | Self-reference | "operation cannot depend on itself" |
| `operations.dependsOn` | Cycle in dependency graph | "circular dependency detected in operation graph" |

### Parameter Validation

| Path | Condition | Message |
|------|-----------|---------|
| `operations[i].defaultParameters.{field}` | Required field missing | "is required for kind '{KIND}'" |
| `operations[i].defaultParameters.{field}` | Value not in enum | "must be one of: {values}" |

### ConfigSchema Validation

| Path | Condition | Message |
|------|-----------|---------|
| `configSchema` | Not a JSON object | "must be a JSON object" |
| `configSchema.type` | Not `"object"` | "must be \"object\"" |
| `configSchema.properties` | Not a JSON object | "must be a JSON object" |
| `configSchema.properties.{prop}.x-dimension` | Missing | "is required" |
| `configSchema.properties.{prop}.x-dimension` | Invalid value | "must be one of: MATERIAL, FINISHED_SIZE, ..." |
| `configSchema.properties.{prop}.x-applies-to` | Missing or empty | "is required and must be a non-empty array" |
| `configSchema.properties.{prop}.x-applies-to` | References unknown localId | "references unknown component/operation localId '{id}'" |
| `configSchema.properties.{prop}.type` | Not `"boolean"` for optional-component/optional-finishing | "must be \"boolean\" for {dimension} dimension" |
| `configSchema.properties.{prop}.enum` | Missing for material dimension | "is required for material dimension" |
| `configSchema.properties.{prop}.x-enum-values` | Missing for finished-size | "is required for finished-size dimension" |
| `configSchema.properties.{prop}.x-enum-values.{val}` | Missing width/height | "must include width and height" |

### Instantiation Errors

| Path | Condition | Message |
|------|-----------|---------|
| `templateId` | Template not found | "product template not found" |
| `templateId` | No published version | "template has no published version" |
| `templateId` | Snapshot missing | "published version snapshot not found" |
| `config.*` | Config fails schema validation | (varies by ConfigResolver) |

## 12. Permissions

Product template operations use the `productTemplate` IAM resource with four verbs:

| Permission | Required For |
|------------|-------------|
| `productTemplate:read` | `getProductTemplate`, `listProductTemplateVersions`, `getProductTemplateVersion` |
| `productTemplate:list` | `listProductTemplates` |
| `productTemplate:write` | `upsertProductTemplate`, `publishProductTemplate` |
| `productTemplate:delete` | `deleteProductTemplate` |
| `productTemplate:execute` | `instantiateProductTemplate` |

## 13. Real-World Examples

### Business Cards with Paper and Size Options

```graphql
mutation {
  upsertProductTemplate(input: {
    name: "Business Cards"
    sku: "BC-STD"
    category: "stationery"
    tags: ["business-card", "flatwork"]
    components: [{
      localId: "card", kind: MAIN, name: "Business Card", defaultQuantity: 250
      minQuantity: 50, maxQuantity: 5000, quantityStep: 50
      colors: {
        front: { colors: [ /* 4-color CMYK: C, M, Y, K */ ]}
        back:  { colors: [ /* 4-color CMYK: C, M, Y, K */ ]}
      }
      layout: { unit: MM, substrate: { width: 85, height: 55 }, bleed: { top: 2, right: 2, bottom: 2, left: 2 } }
    }]
    operations: [
      { localId: "print", componentLocalId: "card", kind: DIGITAL_PRINTING, name: "Print Cards" }
      { localId: "cut", componentLocalId: "card", kind: CUTTING, name: "Cut to Size", dependsOn: ["print"] }
      { localId: "lam", componentLocalId: "card", kind: LAMINATING, name: "Laminate",
        defaultParameters: "{\"filmType\":\"soft_touch\",\"side\":\"both\"}", dependsOn: ["print"] }
      { localId: "cut_final", componentLocalId: "card", kind: CUTTING, name: "Final Trim", dependsOn: ["lam"] }
    ]
    configSchema: """
    {
      "type": "object",
      "properties": {
        "paper": {
          "type": "string",
          "title": "Card Stock",
          "enum": ["silk_350gsm", "uncoated_300gsm", "recycled_350gsm"],
          "x-dimension": "MATERIAL",
          "x-applies-to": ["card"],
          "x-enum-labels": {
            "silk_350gsm": "Silk 350gsm",
            "uncoated_300gsm": "Uncoated 300gsm",
            "recycled_350gsm": "Recycled 350gsm"
          }
        },
        "size": {
          "type": "string",
          "title": "Card Size",
          "enum": ["standard", "us", "square"],
          "x-dimension": "FINISHED_SIZE",
          "x-applies-to": ["card"],
          "x-enum-labels": {
            "standard": "Standard (85 x 55 mm)",
            "us": "US (3.5 x 2 in)",
            "square": "Square (65 x 65 mm)"
          },
          "x-enum-values": {
            "standard":  { "width": 85, "height": 55, "unit": "mm" },
            "us":        { "width": 88.9, "height": 50.8, "unit": "mm" },
            "square":    { "width": 65, "height": 65, "unit": "mm" }
          }
        },
        "lamination": {
          "type": "boolean",
          "title": "Soft-Touch Lamination",
          "default": false,
          "x-dimension": "OPTIONAL_FINISHING",
          "x-applies-to": ["lam"]
        }
      }
    }
    """
  }) {
    productTemplate { id status }
    errors { path message }
  }
}
```

### Saddle-Stitched Brochure

```graphql
mutation {
  upsertProductTemplate(input: {
    name: "A4 Saddle-Stitched Brochure"
    sku: "BRO-A4-SS"
    category: "brochures"
    tags: ["a4", "saddle-stitched", "brochure"]
    components: [
      {
        localId: "cover", kind: COVER, name: "Cover", defaultQuantity: 1
        colors: { front: { colors: [/* 4/4 CMYK */] }, back: { colors: [/* 4/4 CMYK */] } }
        layout: { unit: MM, substrate: { width: 210, height: 297 }, bleed: { top: 3, right: 3, bottom: 3, left: 3 } }
      }
      {
        localId: "text", kind: TEXT, name: "Text Block", defaultQuantity: 1
        totalPages: 32
        colors: { front: { colors: [/* 4/4 CMYK */] }, back: { colors: [/* 4/4 CMYK */] } }
        layout: { unit: MM, substrate: { width: 210, height: 297 }, bleed: { top: 3, right: 3, bottom: 3, left: 3 } }
      }
    ]
    operations: [
      { localId: "print_cover", componentLocalId: "cover", kind: OFFSET_PRINTING, name: "Print Cover",
        defaultParameters: "{\"proofRequired\":\"contract\"}" }
      { localId: "print_text", componentLocalId: "text", kind: OFFSET_PRINTING, name: "Print Text",
        defaultParameters: "{\"perfecting\":true}" }
      { localId: "lam_cover", componentLocalId: "cover", kind: LAMINATING, name: "Laminate Cover",
        defaultParameters: "{\"filmType\":\"gloss\",\"side\":\"front\"}", dependsOn: ["print_cover"] }
      { localId: "fold_text", componentLocalId: "text", kind: FOLDING, name: "Fold Signatures",
        defaultParameters: "{\"foldType\":\"french\"}", dependsOn: ["print_text"] }
      { localId: "stitch", kind: SADDLE_STITCHING, name: "Saddle Stitch",
        defaultParameters: "{\"bindingStyle\":\"saddle_stitched\"}", dependsOn: ["lam_cover", "fold_text"] }
      { localId: "trim", kind: CUTTING, name: "Three-Knife Trim", dependsOn: ["stitch"] }
    ]
    configSchema: """
    {
      "type": "object",
      "properties": {
        "paper": {
          "type": "string",
          "title": "Text Paper",
          "enum": ["silk_130gsm", "uncoated_100gsm", "recycled_120gsm"],
          "x-dimension": "MATERIAL",
          "x-applies-to": ["text"],
          "x-enum-labels": {
            "silk_130gsm": "Silk 130gsm",
            "uncoated_100gsm": "Uncoated 100gsm",
            "recycled_120gsm": "Recycled 120gsm"
          }
        },
        "coverLamination": {
          "type": "boolean",
          "title": "Gloss Cover Lamination",
          "default": true,
          "x-dimension": "OPTIONAL_FINISHING",
          "x-applies-to": ["lam_cover"]
        }
      }
    }
    """
  }) {
    productTemplate { id status version }
    errors { path message }
  }
}
```

Key points: the `stitch` operation has no `componentLocalId` (job-level), and depends on operations from both components -- demonstrating cross-component dependency. Cover lamination can be made optional via `configSchema` with the `OPTIONAL_FINISHING` dimension. The text block declares `totalPages: 32` which is written to `component.extensions.totalPages` at instantiation.

## 14. Integration Notes

### Pricing

Price calculation is handled by the Estimate API, not by templates. After instantiation, pass the created job and component details to the Estimate API for pricing based on material, quantity, size, and finishing selections. See the Estimate API documentation for details.

### Artwork

After instantiation, attach customer artwork files to components via the `upsertComponentArtworkFile` mutation. Each component in the instantiated job can receive one or more artwork files linked by component ID.

### Delivery Time

Use operation `expectedDuration` fields and the scheduling API to estimate production time. The dependency graph from the template is preserved in the instantiated job, so critical-path calculations reflect the actual production sequence.

### Page Count

Use the `PAGE_COUNT` config dimension to let customers specify the number of pages. The `totalPages` field on the component spec serves as the default when no config value is provided. At instantiation, the customer's page count (or the default) is written to `component.extensions.totalPages` for downstream imposition and planning. Use `minimum`, `maximum`, and `multipleOf` constraints in the configSchema to enforce valid page counts (e.g., multiples of 4 for signature-based products).
