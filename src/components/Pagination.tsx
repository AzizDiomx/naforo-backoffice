'use client';

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
}

function getVisiblePages(current: number, total: number): Array<number | 'ellipsis-left' | 'ellipsis-right'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const pages: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1];

  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) {
    pages.push('ellipsis-left');
  }

  for (let p = start; p <= end; p++) {
    pages.push(p);
  }

  if (end < total - 1) {
    pages.push('ellipsis-right');
  }

  pages.push(total);
  return pages;
}

export default function Pagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: PaginationProps) {
  if (totalItems === 0) return null;

  const safeTotalPages = Math.max(1, totalPages);
  const safeCurrentPage = Math.min(Math.max(1, currentPage), safeTotalPages);
  const startItem = (safeCurrentPage - 1) * pageSize + 1;
  const endItem = Math.min(safeCurrentPage * pageSize, totalItems);
  const visiblePages = getVisiblePages(safeCurrentPage, safeTotalPages);

  const navButtonStyle = (disabled: boolean) => ({
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '32px',
    padding: '0 10px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    backgroundColor: disabled ? '#f8fafc' : '#ffffff',
    color: disabled ? '#94a3b8' : '#0f172a',
    cursor: disabled ? 'not-allowed' : 'pointer',
    fontSize: '0.78rem',
    fontWeight: 600,
    transition: 'all 0.15s ease',
  });

  return (
    <div style={{
      padding: '14px 20px',
      borderTop: '1px solid #e2e8f0',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: '12px',
      backgroundColor: '#ffffff',
      fontSize: '0.8125rem',
      color: '#64748b'
    }}>
      {/* Total Items Info & Page Size */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
        <span>
          Affichage de <strong style={{ color: '#0f172a' }}>{startItem}</strong> à{' '}
          <strong style={{ color: '#0f172a' }}>{endItem}</strong> sur{' '}
          <strong style={{ color: '#0f172a' }}>{totalItems.toLocaleString('fr-FR')}</strong> élément{totalItems > 1 ? 's' : ''}
        </span>

        {onPageSizeChange && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>Afficher</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              style={{
                padding: '5px 10px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.78rem',
                fontWeight: 600,
                backgroundColor: '#f8fafc',
                color: '#0f172a',
                cursor: 'pointer',
                outline: 'none'
              }}
            >
              <option value={10}>10 / page</option>
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>
        )}
      </div>

      {/* Navigation Buttons + Page Numbers */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        {safeTotalPages > 3 && (
          <button
            type="button"
            onClick={() => onPageChange(1)}
            disabled={safeCurrentPage <= 1}
            title="Première page"
            style={{ ...navButtonStyle(safeCurrentPage <= 1), padding: '0 8px' }}
          >
            <ChevronsLeft size={15} />
          </button>
        )}

        <button
          type="button"
          onClick={() => onPageChange(safeCurrentPage - 1)}
          disabled={safeCurrentPage <= 1}
          style={navButtonStyle(safeCurrentPage <= 1)}
        >
          <ChevronLeft size={15} style={{ marginRight: '2px' }} /> Précédent
        </button>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', margin: '0 2px' }}>
          {visiblePages.map((item) => {
            if (item === 'ellipsis-left' || item === 'ellipsis-right') {
              return (
                <span
                  key={item}
                  style={{
                    padding: '0 6px',
                    color: '#94a3b8',
                    fontWeight: 700,
                    userSelect: 'none',
                  }}
                >
                  …
                </span>
              );
            }

            const isActive = item === safeCurrentPage;
            return (
              <button
                key={item}
                type="button"
                onClick={() => onPageChange(item)}
                aria-current={isActive ? 'page' : undefined}
                style={{
                  minWidth: '32px',
                  height: '32px',
                  padding: '0 8px',
                  borderRadius: '8px',
                  border: isActive ? '1px solid var(--primary)' : '1px solid #e2e8f0',
                  backgroundColor: isActive ? 'var(--primary)' : '#ffffff',
                  color: isActive ? '#ffffff' : '#334155',
                  fontSize: '0.78rem',
                  fontWeight: isActive ? 700 : 600,
                  cursor: isActive ? 'default' : 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {item}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(safeCurrentPage + 1)}
          disabled={safeCurrentPage >= safeTotalPages}
          style={navButtonStyle(safeCurrentPage >= safeTotalPages)}
        >
          Suivant <ChevronRight size={15} style={{ marginLeft: '2px' }} />
        </button>

        {safeTotalPages > 3 && (
          <button
            type="button"
            onClick={() => onPageChange(safeTotalPages)}
            disabled={safeCurrentPage >= safeTotalPages}
            title="Dernière page"
            style={{ ...navButtonStyle(safeCurrentPage >= safeTotalPages), padding: '0 8px' }}
          >
            <ChevronsRight size={15} />
          </button>
        )}
      </div>
    </div>
  );
}
