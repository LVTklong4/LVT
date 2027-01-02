/**
 * Builds unified LINE Flex Carousel + FREE Quick Reply buttons
 * covering Monthly Stalls, Room Rentals, and Storage in one reply.
 */

function fmtMoney(val) {
  const num = Number(val || 0);
  const rounded = Math.round(num * 100) / 100;
  const hasFraction = Math.abs(rounded % 1) > 0.0001;
  return rounded.toLocaleString('th-TH', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0
  });
}

function buildMonthlyBubble(customerName, monthly, liffUrl) {
  const totalRemaining = monthly.reduce((sum, m) => sum + (m.remaining || 0), 0);
  const firstMinDue = monthly[0]?.minDue || null;

  const contractBoxes = monthly.slice(0, 3).map(m => ({
    type: 'box',
    layout: 'vertical',
    backgroundColor: '#FAF7F2',
    borderColor: '#E7DACB',
    borderWidth: '1px',
    cornerRadius: 'md',
    paddingAll: 'md',
    spacing: 'xs',
    contents: [
      {
        type: 'box',
        layout: 'horizontal',
        contents: [
          { type: 'text', text: `ล็อค ${m.stalls}`, weight: 'bold', size: 'sm', color: '#4A2E1B', flex: 3, wrap: true },
          { type: 'text', text: m.bookingMonth, size: 'xs', color: '#8B4513', weight: 'bold', align: 'end', flex: 2 }
        ]
      },
      {
        type: 'box',
        layout: 'horizontal',
        contents: [
          {
            type: 'text',
            size: 'xs',
            flex: 3,
            contents: [
              { type: 'span', text: 'ชำระแล้ว', color: '#15803D', weight: 'bold' },
              { type: 'span', text: ' / ', color: '#9CA3AF' },
              { type: 'span', text: 'ยอดรวม', color: '#6B7280' }
            ]
          },
          {
            type: 'text',
            size: 'xs',
            align: 'end',
            flex: 3,
            contents: [
              { type: 'span', text: fmtMoney(m.paidAmount), color: m.paidAmount > 0 ? '#15803D' : '#6B7280', weight: 'bold' },
              { type: 'span', text: ' / ', color: '#9CA3AF' },
              { type: 'span', text: fmtMoney(m.totalPrice), color: '#374151', weight: 'bold' }
            ]
          }
        ]
      },
      {
        type: 'box',
        layout: 'horizontal',
        contents: [
          { type: 'text', text: 'ยอดค้างชำระ', size: 'xs', weight: 'bold', color: '#374151', flex: 3 },
          {
            type: 'text',
            text: m.remaining > 0 ? `${fmtMoney(m.remaining)} บ.` : 'ชำระครบแล้ว',
            size: 'sm',
            weight: 'bold',
            color: m.remaining > 0 ? '#DC2626' : '#15803D',
            align: 'end',
            flex: 3
          }
        ]
      }
    ]
  }));

  if (firstMinDue && !firstMinDue.allFulfilled) {
    contractBoxes.push({
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#FFFBEB',
      borderColor: '#F59E0B',
      borderWidth: '1px',
      cornerRadius: 'md',
      paddingAll: 'md',
      spacing: 'xs',
      contents: [
        { type: 'text', text: `ยอดขั้นต่ำ ณ ${firstMinDue.dateLabel}`, size: 'xs', weight: 'bold', color: '#92400E' },
        ...firstMinDue.lines.map(l => ({
          type: 'box',
          layout: 'horizontal',
          contents: [
            { type: 'text', text: l.label, size: 'xxs', color: '#78350F', flex: 4, wrap: true },
            {
              type: 'text',
              text: l.isFulfilled ? 'ครบแล้ว' : `${fmtMoney(l.amountDue)} บ.`,
              size: 'xs',
              weight: 'bold',
              color: l.isFulfilled ? '#15803D' : '#92400E',
              align: 'end',
              flex: 2
            }
          ]
        })),
        { type: 'separator', color: '#FCD34D', margin: 'xs' },
        {
          type: 'box',
          layout: 'horizontal',
          contents: [
            { type: 'text', text: 'รวมขั้นต่ำวันนี้', size: 'xs', weight: 'bold', color: '#78350F', flex: 3 },
            { type: 'text', text: `${fmtMoney(firstMinDue.totalMinDueToday)} บ.`, size: 'sm', weight: 'bold', color: '#B91C1C', align: 'end', flex: 3 }
          ]
        }
      ]
    });
  }

  return {
    type: 'bubble',
    size: 'mega',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#5D4037',
      paddingAll: 'lg',
      contents: [
        { type: 'text', text: 'ล็อครายเดือน • ตลาดลาดสวายวินเทจ', color: '#FDE68A', size: 'xs', weight: 'bold' },
        { type: 'text', text: customerName || 'ผู้ค้ารายเดือน', color: '#FFFFFF', size: 'lg', weight: 'bold', margin: 'xs', wrap: true }
      ]
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: 'lg',
      contents: [
        ...contractBoxes,
        {
          type: 'box',
          layout: 'vertical',
          backgroundColor: '#ECFDF5',
          cornerRadius: 'md',
          paddingAll: 'sm',
          margin: 'sm',
          contents: [
            { type: 'text', text: 'กสิกรไทย 204-1-25235-1', size: 'xs', weight: 'bold', color: '#065F46' },
            { type: 'text', text: 'บจก.เดอะเบสพัฒนาและธุรกิจ', size: 'xxs', color: '#047857' }
          ]
        }
      ]
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'xs',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: totalRemaining > 0 ? '#06C755' : '#8B4513',
          height: 'sm',
          action: {
            type: 'uri',
            label: totalRemaining > 0 ? 'เปิดดูบิล / ส่งสลิป' : 'เปิดศูนย์บริการร้านค้า',
            uri: `${liffUrl}?tab=monthly`
          }
        }
      ]
    }
  };
}

function buildRoomBubble(customerName, rooms, liffUrl) {
  const roomBoxes = rooms.slice(0, 3).map(rm => {
    const latestInv = rm.invoices[0];
    return {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#F5F3FF',
      borderColor: '#DDD6FE',
      borderWidth: '1px',
      cornerRadius: 'md',
      paddingAll: 'md',
      spacing: 'xs',
      contents: [
        {
          type: 'box',
          layout: 'horizontal',
          contents: [
            { type: 'text', text: `ห้อง ${rm.roomNo}`, weight: 'bold', size: 'sm', color: '#4C1D95', flex: 3 },
            { type: 'text', text: latestInv ? latestInv.billingMonth : 'ปกติ', size: 'xs', color: '#6D28D9', weight: 'bold', align: 'end', flex: 3 }
          ]
        },
        latestInv
          ? {
              type: 'box',
              layout: 'vertical',
              spacing: 'xs',
              contents: [
                {
                  type: 'text',
                  text: `ค่าเช่า ${fmtMoney(latestInv.rentAmount)} | น้ำ ${fmtMoney(latestInv.waterAmount)} | ไฟ ${fmtMoney(latestInv.elecAmount)}`,
                  size: 'xxs',
                  color: '#5B21B6',
                  wrap: true
                },
                {
                  type: 'box',
                  layout: 'horizontal',
                  contents: [
                    {
                      type: 'text',
                      size: 'xs',
                      flex: 3,
                      contents: [
                        { type: 'span', text: 'ชำระแล้ว', color: '#15803D', weight: 'bold' },
                        { type: 'span', text: ' / ', color: '#9CA3AF' },
                        { type: 'span', text: 'ยอดรวม', color: '#6B7280' }
                      ]
                    },
                    {
                      type: 'text',
                      size: 'xs',
                      align: 'end',
                      flex: 3,
                      contents: [
                        { type: 'span', text: fmtMoney(latestInv.paidAmount), color: latestInv.paidAmount > 0 ? '#15803D' : '#6B7280', weight: 'bold' },
                        { type: 'span', text: ' / ', color: '#9CA3AF' },
                        { type: 'span', text: fmtMoney(latestInv.totalAmount), color: '#374151', weight: 'bold' }
                      ]
                    }
                  ]
                },
                {
                  type: 'box',
                  layout: 'horizontal',
                  contents: [
                    { type: 'text', text: 'ยอดค้างชำระ', size: 'xs', weight: 'bold', color: '#374151', flex: 3 },
                    {
                      type: 'text',
                      text: latestInv.remaining > 0 ? `${fmtMoney(latestInv.remaining)} บ.` : 'ชำระครบแล้ว',
                      size: 'sm',
                      weight: 'bold',
                      color: latestInv.remaining > 0 ? '#DC2626' : '#15803D',
                      align: 'end',
                      flex: 3
                    }
                  ]
                }
              ]
            }
          : {
              type: 'text',
              text: `ค่าเช่า ${fmtMoney(rm.rentAmount)} บ./เดือน (ยังไม่มียอดค้าง)`,
              size: 'xs',
              color: '#4B5563',
              wrap: true
            }
      ]
    };
  });

  return {
    type: 'bubble',
    size: 'mega',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#4C1D95',
      paddingAll: 'lg',
      contents: [
        { type: 'text', text: 'ห้องเช่า • ตลาดลาดสวายวินเทจ', color: '#DDD6FE', size: 'xs', weight: 'bold' },
        { type: 'text', text: customerName || 'ผู้เช่าห้อง', color: '#FFFFFF', size: 'lg', weight: 'bold', margin: 'xs', wrap: true }
      ]
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: 'lg',
      contents: roomBoxes
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#6D28D9',
          height: 'sm',
          action: {
            type: 'uri',
            label: 'ดูรายละเอียดห้องเช่า / ส่งสลิป',
            uri: `${liffUrl}?tab=room`
          }
        }
      ]
    }
  };
}

function buildStorageBubble(customerName, storage, liffUrl) {
  const boxes = storage.slice(0, 3).map(st => {
    const overdue = typeof st.daysLeft === 'number' && st.daysLeft < 0;
    const soon = typeof st.daysLeft === 'number' && st.daysLeft >= 0 && st.daysLeft <= 2;
    return {
      type: 'box',
      layout: 'vertical',
      backgroundColor: overdue ? '#FEF2F2' : '#FFF7ED',
      borderColor: overdue ? '#FECACA' : '#FED7AA',
      borderWidth: '1px',
      cornerRadius: 'md',
      paddingAll: 'md',
      spacing: 'xs',
      contents: [
        {
          type: 'box',
          layout: 'horizontal',
          contents: [
            { type: 'text', text: `ฝากของ ล็อค ${st.stallName}`, weight: 'bold', size: 'sm', color: '#9A3412', flex: 3 },
            { type: 'text', text: st.status, size: 'xs', weight: 'bold', color: overdue ? '#DC2626' : '#C2410C', align: 'end', flex: 2 }
          ]
        },
        {
          type: 'text',
          text: `ครบกำหนด: ${st.endDate || '-'}${typeof st.daysLeft === 'number' ? (overdue ? ` (เกินกำหนด ${Math.abs(st.daysLeft)} วัน)` : soon ? ` (เหลือ ${st.daysLeft} วัน)` : ` (เหลือ ${st.daysLeft} วัน)`) : ''}`,
          size: 'xs',
          color: overdue ? '#B91C1C' : '#7C2D12',
          wrap: true
        }
      ]
    };
  });

  return {
    type: 'bubble',
    size: 'mega',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#C2410C',
      paddingAll: 'lg',
      contents: [
        { type: 'text', text: 'บริการฝากของ • ตลาดลาดสวายวินเทจ', color: '#FFEDD5', size: 'xs', weight: 'bold' },
        { type: 'text', text: customerName || 'ลูกค้าฝากของ', color: '#FFFFFF', size: 'lg', weight: 'bold', margin: 'xs', wrap: true }
      ]
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: 'lg',
      contents: boxes
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#EA580C',
          height: 'sm',
          action: {
            type: 'uri',
            label: 'ดูรายละเอียดฝากของ',
            uri: `${liffUrl}?tab=storage`
          }
        }
      ]
    }
  };
}

/**
 * Builds FREE Quick Reply shortcut buttons attached to LINE Reply messages.
 */
export function buildCustomerQuickReply({ hasMonthly = false, hasRooms = false, hasStorage = false, liffUrl }) {
  const items = [
    {
      type: 'action',
      action: { type: 'message', label: 'เช็คยอดล่าสุด', text: 'เช็คยอด' }
    },
    {
      type: 'action',
      action: { type: 'uri', label: 'ศูนย์บริการร้านค้า', uri: `${liffUrl}?tab=overview` }
    }
  ];

  if (hasMonthly) {
    items.push({
      type: 'action',
      action: { type: 'uri', label: 'แจ้งลาหยุด / ต่อล็อค', uri: `${liffUrl}?tab=monthly` }
    });
  }
  if (hasRooms) {
    items.push({
      type: 'action',
      action: { type: 'uri', label: 'ดูบิลห้องเช่า', uri: `${liffUrl}?tab=room` }
    });
  }
  if (hasStorage) {
    items.push({
      type: 'action',
      action: { type: 'uri', label: 'เช็กฝากของ', uri: `${liffUrl}?tab=storage` }
    });
  }

  return { items: items.slice(0, 6) };
}

/**
 * Builds a single Flex message (single bubble or swipeable carousel) across all active modules.
 */
export function buildUnifiedBalanceFlexMessage({ customerName, monthly = [], rooms = [], storage = [], liffUrl }) {
  const bubbles = [];
  if (monthly.length > 0) bubbles.push(buildMonthlyBubble(customerName, monthly, liffUrl));
  if (rooms.length > 0) bubbles.push(buildRoomBubble(customerName, rooms, liffUrl));
  if (storage.length > 0) bubbles.push(buildStorageBubble(customerName, storage, liffUrl));

  if (bubbles.length === 0) return null;

  const quickReply = buildCustomerQuickReply({
    hasMonthly: monthly.length > 0,
    hasRooms: rooms.length > 0,
    hasStorage: storage.length > 0,
    liffUrl
  });

  return {
    type: 'flex',
    altText: `สรุปยอดค่าบริการตลาดนัดลาดสวายวินเทจ - ${customerName || 'ผู้ค้า'}`,
    contents: bubbles.length === 1 ? bubbles[0] : { type: 'carousel', contents: bubbles },
    quickReply
  };
}
