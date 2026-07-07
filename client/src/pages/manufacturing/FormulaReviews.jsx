import React, { useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import { toast } from 'react-hot-toast';
import { PageHeader, Spinner, Empty, RecordPagination, RecordSearchFilter, useRecordPagination } from '../../components/ui';
import { GitCompareArrows, SearchX } from 'lucide-react';

const normalizeItems = (snapshot) => (snapshot?.items || []).map((item, index) => ({
  id: item.id || item.itemId || `${item.itemCode || 'item'}-${index}`,
  itemId: item.itemId || item.item?.id || '',
  name: item.itemName || item.item?.itemName || '-',
  code: item.itemCode || item.item?.itemCode || '-',
  qty: Number(item.qty || 0),
  unit: item.unit || item.item?.unit?.unitCode || ''
}));

const FormulaReviews = () => {
  const [reviews, setReviews] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recordFilterIds, setRecordFilterIds] = useState(null);
  const [selectedReview, setSelectedReview] = useState(null);

  const fetchReviews = async () => {
    setLoading(true);
    try {
      const [reviewsRes, productsRes] = await Promise.all([
        api.get('/manufacturing/formula-reviews'),
        api.get('/products').catch(() => ({ data: { data: [] } }))
      ]);
      setReviews(reviewsRes.data.data || []);
      setProducts(productsRes.data?.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Formula review records load nahi hue');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReviews();
  }, []);

  const stockByItemId = useMemo(() => {
    const map = new Map();
    products.forEach(p => {
      if (!p.itemId) return;
      map.set(String(p.itemId), (map.get(String(p.itemId)) || 0) + Number(p.quantity || 0));
    });
    return map;
  }, [products]);

  const getStockForItem = (itemId) => Number(stockByItemId.get(String(itemId)) || 0);

  const filteredReviews = useMemo(() => {
    if (recordFilterIds === null) return reviews;
    return reviews.filter(review => recordFilterIds.includes(review.id));
  }, [reviews, recordFilterIds]);

  const pagination = useRecordPagination(filteredReviews, {
    resetKey: JSON.stringify({ recordFilterIds })
  });

  const renderSnapshot = (snapshot, title) => (
    <div className="rounded-2xl border border-border bg-background p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{title}</p>
        <span className="rounded-full bg-muted px-2 py-1 text-[10px] font-black uppercase text-muted-foreground">
          {normalizeItems(snapshot).length} lines
        </span>
      </div>
      <div className="max-h-72 overflow-y-auto pr-1">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              <th className="py-3">Raw Material</th>
              <th className="py-3 text-right">Stock</th>
              <th className="py-3 text-right">Qty</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {normalizeItems(snapshot).map(item => {
              const stock = getStockForItem(item.itemId);
              return (
                <tr key={item.id}>
                  <td className="py-3 pr-3">
                    <p className="text-xs font-black uppercase text-foreground">{item.name}</p>
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">{item.code}</p>
                  </td>
                  <td className="py-3 text-right text-xs font-black">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${stock > 0 ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}`}>
                      {stock.toFixed(3)}
                    </span>
                  </td>
                  <td className="py-3 text-right text-xs font-black text-foreground">{item.qty} {item.unit}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="pb-10">
      <PageHeader
        title="Lab Formula Review Register"
        subtitle="Previous formula, approved formula, reviewer, revision and final approval lock history."
        icon={<GitCompareArrows className="size-6 text-cyan-500" />}
      />

      <div className="record-filter-card card p-4 mb-6">
        <RecordSearchFilter
          label="Formula Review Search"
          options={reviews.map(review => ({
            label: `${review.workOrder?.woNo || ''} - ${review.approvedSnapshot?.productName || review.workOrder?.bom?.productName || ''}`,
            value: review.id
          }))}
          value={recordFilterIds}
          onChange={setRecordFilterIds}
          placeholder="All Formula Reviews"
        />
      </div>

      {loading ? <Spinner /> : (
        <div className="record-table-card card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">
              <thead className="table-head">
                <tr>
                  {['Work Order', 'Reviewer', 'Previous Formula', 'Approved Formula', 'Revision', 'Changed', 'Status', 'Date', 'Action'].map(header => (
                    <th key={header} className="table-th">{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredReviews.length === 0 ? (
                  <tr>
                    <td colSpan={9}>
                      <div className="flex flex-col items-center justify-center py-16 text-center">
                        <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-muted">
                          <SearchX className="size-6 text-muted-foreground/60" />
                        </div>
                        <p className="text-sm font-semibold text-foreground">No formula review records</p>
                        <p className="text-xs text-muted-foreground">Lab approval ke baad records yaha show honge.</p>
                      </div>
                    </td>
                  </tr>
                ) : pagination.pageRecords.map(review => (
                  <tr key={review.id} data-record-id={review.id} className="transition-colors hover:bg-muted/50 border-b border-border">
                    <td className="table-td py-5">
                      <div className="font-mono text-xs font-black text-primary">{review.workOrder?.woNo || '-'}</div>
                      <div className="text-[10px] font-bold uppercase text-muted-foreground">{review.workOrder?.requestDepartment || 'GENERAL'}</div>
                    </td>
                    <td className="table-td py-5">
                      <div className="text-xs font-black uppercase text-foreground">{review.reviewedByName || '-'}</div>
                      <div className="text-[10px] font-bold uppercase text-muted-foreground">Lab checker</div>
                    </td>
                    <td className="table-td py-5 text-xs font-black uppercase text-muted-foreground">{review.previousSnapshot?.productName || review.workOrder?.bom?.productName || '-'}</td>
                    <td className="table-td py-5 text-xs font-black uppercase text-foreground">{review.approvedSnapshot?.productName || '-'}</td>
                    <td className="table-td py-5">
                      <span className="rounded-full bg-muted px-3 py-1 text-[10px] font-black uppercase text-muted-foreground">
                        {review.revisionBefore} {'->'} {review.revisionAfter}
                      </span>
                    </td>
                    <td className="table-td py-5">
                      <span className={`rounded-full px-3 py-1 text-[10px] font-black uppercase ${review.formulaChanged ? 'bg-amber-500/10 text-amber-500' : 'bg-emerald-500/10 text-emerald-500'}`}>
                        {review.formulaChanged ? 'Changed' : 'Same'}
                      </span>
                    </td>
                    <td className="table-td py-5">
                      <span className={`rounded-full px-3 py-1 text-[10px] font-black uppercase ${review.status === 'APPROVED' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}`}>
                        {review.status}
                      </span>
                    </td>
                    <td className="table-td py-5 text-xs font-bold text-muted-foreground">{review.createdAt?.split('T')[0]}</td>
                    <td className="table-td py-5">
                      <button type="button" onClick={() => setSelectedReview(review)} className="btn-secondary h-9 px-4 text-[10px]">
                        Compare
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <RecordPagination
            page={pagination.page}
            totalRecords={pagination.totalRecords}
            pageSize={pagination.pageSize}
            onPageChange={pagination.setPage}
            label="formula reviews"
          />
        </div>
      )}

      {selectedReview && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center overflow-hidden bg-background/80 px-3 py-6 backdrop-blur-sm sm:px-5 sm:py-8">
          <div className="max-h-[calc(100vh-3rem)] w-full max-w-5xl overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
            <div className="flex items-center justify-between border-b border-border bg-muted/50 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-foreground">Formula Comparison</h2>
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{selectedReview.workOrder?.woNo} / REV {selectedReview.revisionBefore} {'->'} {selectedReview.revisionAfter}</p>
              </div>
              <button type="button" onClick={() => setSelectedReview(null)} className="text-muted-foreground transition-colors hover:text-foreground">Close</button>
            </div>
            <div className="custom-scrollbar max-h-[calc(100vh-8rem)] overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {renderSnapshot(selectedReview.previousSnapshot, 'Previous Formula')}
                {renderSnapshot(selectedReview.approvedSnapshot, 'Approved Formula')}
              </div>
              {selectedReview.remark && (
                <div className="mt-4 rounded-2xl border border-border bg-background p-4 text-sm font-bold text-muted-foreground">
                  {selectedReview.remark}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FormulaReviews;
