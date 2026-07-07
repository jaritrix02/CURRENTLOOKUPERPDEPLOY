# Excel-Like Filter System

Production-ready Excel-like filter system for React applications with 25+ features including:

## Features Overview

1. **Column Filter**
   - Filter icons in every column header
   - Popup with search, select all, checkboxes, buttons

2. **Advanced Search**
   - Instant filtering with case-insensitive matching
   - Partial text matching (e.g., "abc" matches "ABC123", "abc", "XABC", "123abc")

3. **Unique Values Only**
   - Removes duplicate values from filter options
   - Handles empty/null/undefined values

4. **Multi-Selection Support**
   - Select multiple values simultaneously
   - Combined filtering logic

5. **Blank Value Support**
   - Special "(Blanks)" option for empty values
   - Display rows with blank/empty/null values

6. **Comprehensive Sorting**
   - 6 sorting options (A→Z, Z→A, Smallest→Largest, Largest→Smallest, Oldest→Newest, Newest→Oldest)
   - Automatic column type detection
   - Datatype-aware sorting

7. **Column Type Detection**
   - Automatically detect: Text, Number, Date, Boolean, Mixed
   - Different filtering options per datatype

8. **Advanced Filtering by Type**
   - **Number**: Equals, Not Equals, Greater Than, Greater Than Equal, Less Than, Less Than Equal, Between
   - **Date**: Today, Yesterday, Tomorrow, This Week, Last Week, This Month, Last Month, This Year, Custom Range
   - **Text**: Contains, Does Not Contain, Starts With, Ends With, Equals, Not Equals
   - **Boolean**: True, False

9. **Flexible Conditions**
   - AND/OR logical operators
   - Support for complex expressions like: `Quantity > 100 AND Status = Active`

10. **Multiple Column Filters**
    - Filter across multiple columns simultaneously
    - Combine filters from different columns

11. **Visual Indicators**
    - Blue/highlightern filter icons when active
    - Clear visual feedback for applied filters

12. **Persistence**
    - Filters persist across pagination and sorting
    - Local storage support (optional)
    - State management for data refresh

13. **High Performance**
    - Supports 10,000+ rows efficiently
    - Optimized algorithms for large datasets
    - No unnecessary re-renders
    - Virtualization support

14. **Modern UI**
    - Rounded popup with shadow effects
    - Sticky headers
    - Responsive design
    - Dark/Light mode support
    - Keyboard navigation (Arrow keys, Enter, Escape, Tab)

15. **Accessibility**
    - ARIA labels and screen reader support
    - Keyboard-only operation
    - Focus management

16. **Smart Popup Behavior**
    - Close on outside click
    - Escape key closes popup
    - Auto-align with column
    - Reposition if near screen edge

17. **Complete Data Type Support**
    - Handle: Null, Undefined, Empty strings, Boolean, Numbers, Dates, Text

18. **API Integration**
    - Client-side filtering support
    - Server-side API payload structure
    - Full API integration examples

19. **Clean Architecture**
    - Modular components
    - Custom hooks
    - Utilities and helpers
    - TypeScript support
    - Tailwind CSS styling
    - Separated concerns

20. **Production Ready**
    - Scalability for large datasets
    - Clean, reusable, modular code
    - Complete documentation
    - Performance optimized
    - Easy maintenance

## Technical Specifications

### Architecture
```
src/
├── components/        # Reusable filter components
│   ├── FilterPopup.tsx
│   ├── FilterIcon.tsx
│   ├── SearchBox.tsx
│   └── ...
├── hooks/             # Custom React hooks
│   ├── useFilterState.ts
│   ├── useColumnFilter.ts
│   ├── useSearch.ts
│   └── ...
├── utils/             # Helper functions
│   ├── filterUtils.ts
│   ├── sortUtils.ts
│   ├── typeDetection.ts
│   └── ...
├── types/             # Type definitions
│   ├── Filter.ts
│   ├── Column.ts
│   └── ...
├── services/          # Filter and sorting services
│   ├── FilterService.ts
│   ├── SortService.ts
│   └── ...
└── contexts/          # State management
    ├── FilterContext.tsx
    └── ...
```

### Dependencies
- React + TypeScript
- Tailwind CSS
- react-table (for table structure)
- lodash (utility functions)
- date-fns (date handling)
- framer-motion (animations)

### API Payload Structure
```json
{
  "filters": [
    {
      "column": "status",
      "operator": "equals",
      "value": "Active"
    },
    {
      "column": "quantity",
      "operator": "greaterThan",
      "value": 100
    }
  ],
  "sort": [
    {
      "column": "date",
      "direction": "desc"
    }
  ]
}
```

## Usage Examples

### Basic Usage
```tsx
import { DataTable } from './components/DataTable'

const columns = [
  { header: 'Name', accessor: 'name' },
  { header: 'Age', accessor: 'age' },
  { header: 'Status', accessor: 'status' }
]

const data = [
  { name: 'John', age: 25, status: 'Active' },
  { name: 'Jane', age: 30, status: 'Inactive' },
  // ... more data
]

<DataTable columns={columns} data={data} />
```

### Advanced Configuration
```tsx
<DataTable
  columns={columns}
  data={data}
  filters={{ columnTypes: 'auto' }} // auto-detect column types
  sort={{ enabled: true }}
  search={{ enabled: true, placeholder: 'Search...' }}
  pagination={{ enabled: true, pageSize: 50 }}
  virtualization={{ enabled: true, overscan: 20 }}
/>
```

## Development

### Installation
```bash
npm install
npm run dev
```

### Build
```bash
npm run build
```

### Preview
```bash
npm run preview
```

## Browser Support
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

## Accessibility
- WCAG 2.1 AA compliant
- Screen reader optimized
- Keyboard navigation supported

## Performance
- Virtual scrolling for large datasets
- Efficient filtering algorithms
- Minimal re-renders with memoization
- Support for 100,000+ rows

This system is designed to be a drop-in replacement for basic table filtering, providing a powerful Excel-like experience with all the features users expect from modern data grids.
