import {test} from 'node:test';
import assert from 'node:assert/strict';
import {takeaways} from '../src/store/ai-takeaways.mjs';

test('Giữ phản hồi trái chiều khi số tích cực bằng số tiêu cực', () => {
  const aspect = {aspect:'size_fit',positive:4,negative:4,neutral:0,mentioned:8};
  assert.deepEqual(takeaways([aspect]), {praised:[],concerns:[aspect]});
});
test('Không che phản hồi tiêu cực dù phần lớn review tích cực; không sửa dữ liệu đầu vào', () => {
  const rows = [{aspect:'fabric',positive:7,negative:1,neutral:0,mentioned:8},
    {aspect:'price',positive:0,negative:3,neutral:1,mentioned:4}];
  const before = structuredClone(rows);
  const result = takeaways(rows);
  assert.deepEqual(result.praised.map(a=>a.aspect), ['fabric']);
  assert.deepEqual(result.concerns.map(a=>a.aspect), ['price','fabric']);
  assert.deepEqual(rows,before);
});
test('Không tạo lời khen hoặc cảnh báo khi không có dữ liệu hay chỉ có trung tính', () => {
  assert.deepEqual(takeaways(), {praised:[],concerns:[]});
  assert.deepEqual(takeaways([{aspect:'price',positive:0,negative:0,neutral:2,mentioned:2}]), {praised:[],concerns:[]});
});
