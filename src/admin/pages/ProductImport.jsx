import { useRef, useState } from 'react';
import { Layouts, Page, useFetchClient, useNotification } from '@strapi/strapi/admin';
import {
  Badge,
  Box,
  Button,
  Flex,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
  Typography,
} from '@strapi/design-system';
import { Download, Upload } from '@strapi/icons';

const STATUS = {
  'will-create': { label: 'New product', color: 'success' },
  'will-update': { label: 'Update', color: 'secondary' },
  created: { label: 'Added', color: 'success' },
  updated: { label: 'Updated', color: 'secondary' },
  error: { label: 'Problem', color: 'danger' },
};

const messageOf = (error) =>
  (error && error.response && error.response.data && error.response.data.error && error.response.data.error.message) ||
  (error && error.message) ||
  'Something went wrong. Please try again.';

function Step({ number, title, children }) {
  return (
    <Box background="neutral0" hasRadius shadow="filterShadow" padding={6}>
      <Flex direction="column" alignItems="stretch" gap={3}>
        <Typography variant="delta" tag="h2">
          {number}. {title}
        </Typography>
        {children}
      </Flex>
    </Box>
  );
}

export default function ProductImport() {
  const { get, post } = useFetchClient();
  const { toggleNotification } = useNotification();
  const input = useRef(null);

  const [file, setFile] = useState(null);
  const [csv, setCsv] = useState('');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);

  const notify = (type, message) => toggleNotification({ type, message });

  const downloadTemplate = async () => {
    try {
      const { data } = await get('/admin/product-import/template');
      const url = URL.createObjectURL(new Blob([data.csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'product-import-template.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      notify('danger', messageOf(error));
    }
  };

  const choose = async (event) => {
    const chosen = event.target.files && event.target.files[0];
    setReport(null);
    if (!chosen) return;
    setFile(chosen);
    setCsv(await chosen.text());
  };

  const send = async (mode) => {
    setBusy(true);
    try {
      const { data } = await post('/admin/product-import/run', { csv, mode });
      setReport(data);
      if (mode === 'import') {
        notify('success', `Import finished: ${data.created} added, ${data.updated} updated, ${data.errors} skipped.`);
      }
    } catch (error) {
      notify('danger', messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const startOver = () => {
    setFile(null);
    setCsv('');
    setReport(null);
    if (input.current) input.current.value = '';
  };

  const ok = report ? report.created + report.updated : 0;
  const finished = report && report.mode === 'import';

  return (
    <Page.Main>
      <Page.Title>Import products</Page.Title>
      <Layouts.Header
        title="Import products"
        subtitle="Add or update many products at once from a spreadsheet saved as a CSV file."
      />
      <Layouts.Content>
        <Flex direction="column" alignItems="stretch" gap={6}>
          <Step number={1} title="Download the template">
            <Typography>
              Open it in Excel or Google Sheets and add one product per row. Name and Product type
              are required. Product type and Sub-category must be spelled as they are in the dashboard.
              Leave a cell empty if you do not need it. Pictures are added afterwards on each
              product.
            </Typography>
            <Box>
              <Button variant="secondary" startIcon={<Download />} onClick={downloadTemplate}>
                Download template
              </Button>
            </Box>
          </Step>

          <Step number={2} title="Choose your file">
            <Typography>
              Save your sheet as CSV (File, then Save as, then CSV). Products whose SKU already
              exists are updated; empty cells keep the existing value. New products are saved as
              drafts unless the Publish column says yes.
            </Typography>
            <input ref={input} type="file" accept=".csv,text/csv" onChange={choose} />
          </Step>

          <Step number={3} title="Check, then import">
            <Typography>
              Checking reads the whole file and lists any problems. Nothing is saved until you
              press Import.
            </Typography>
            <Flex gap={3}>
              <Button variant="secondary" disabled={!csv || busy} loading={busy && !finished} onClick={() => send('check')}>
                Check file
              </Button>
              <Button
                startIcon={<Upload />}
                disabled={!report || report.mode !== 'check' || ok === 0 || busy}
                onClick={() => send('import')}
              >
                {report && report.mode === 'check' && ok > 0
                  ? `Import ${ok} product${ok === 1 ? '' : 's'}`
                  : 'Import'}
              </Button>
              {finished && (
                <Button variant="tertiary" onClick={startOver}>
                  Import another file
                </Button>
              )}
            </Flex>
            {file && (
              <Typography textColor="neutral600" variant="pi">
                Selected file: {file.name}
              </Typography>
            )}
          </Step>

          {report && (
            <Box background="neutral0" hasRadius shadow="filterShadow" padding={6}>
              <Flex direction="column" alignItems="stretch" gap={4}>
                <Typography variant="delta" tag="h2">
                  {finished ? 'Import finished' : 'Check result'}
                </Typography>
                <Flex gap={2} wrap="wrap">
                  <Badge active>{report.created} {finished ? 'added' : 'new'}</Badge>
                  <Badge>{report.updated} {finished ? 'updated' : 'to update'}</Badge>
                  <Badge>{report.errors} with problems{finished ? ' (skipped)' : ' (will be skipped)'}</Badge>
                  {finished && <Badge>{report.published} published</Badge>}
                </Flex>
                {report.ignoredColumns.length > 0 && (
                  <Typography textColor="neutral600">
                    Columns not recognised and ignored: {report.ignoredColumns.join(', ')}
                  </Typography>
                )}
                {finished && (
                  <Typography>
                    Products that are not published stay hidden from the website. Publish them from
                    Content Manager, Store Product.
                  </Typography>
                )}
                <Box overflow="auto" style={{ maxHeight: '480px' }}>
                  <Table colCount={5} rowCount={report.rows.length}>
                    <Thead>
                      <Tr>
                        <Th>Row</Th>
                        <Th>Product</Th>
                        <Th>SKU</Th>
                        <Th>Result</Th>
                        <Th>What to fix</Th>
                      </Tr>
                    </Thead>
                    <Tbody>
                      {report.rows.map((row) => (
                        <Tr key={row.line}>
                          <Td>{row.line}</Td>
                          <Td>{row.name || '-'}</Td>
                          <Td>{row.sku || '-'}</Td>
                          <Td>
                            <Badge active={row.status !== 'error'}>
                              {(STATUS[row.status] || {}).label || row.status}
                              {row.published ? ' and published' : ''}
                            </Badge>
                          </Td>
                          <Td>{row.problems.join(' ')}</Td>
                        </Tr>
                      ))}
                    </Tbody>
                  </Table>
                </Box>
              </Flex>
            </Box>
          )}
        </Flex>
      </Layouts.Content>
    </Page.Main>
  );
}
