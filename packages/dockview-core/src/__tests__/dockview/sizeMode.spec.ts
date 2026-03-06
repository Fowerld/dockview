import { DockviewComponent } from '../../dockview/dockviewComponent';
import {
    GroupPanelPartInitParameters,
    IContentRenderer,
} from '../../dockview/types';
import { PanelUpdateEvent } from '../../panel/types';
import { Emitter } from '../../events';

class PanelContentPartTest implements IContentRenderer {
    element: HTMLElement = document.createElement('div');

    readonly _onDidDispose = new Emitter<void>();
    readonly onDidDispose = this._onDidDispose.event;

    isDisposed: boolean = false;

    constructor(
        public readonly id: string,
        public readonly component: string
    ) {
        this.element.classList.add(`testpanel-${id}`);
    }

    init(parameters: GroupPanelPartInitParameters): void {
        //noop
    }

    layout(width: number, height: number): void {
        //noop
    }

    update(event: PanelUpdateEvent): void {
        //noop
    }

    toJSON(): object {
        return { id: this.component };
    }

    focus(): void {
        //noop
    }

    dispose(): void {
        this.isDisposed = true;
        this._onDidDispose.fire();
        this._onDidDispose.dispose();
    }
}

function createDockview(container: HTMLElement): DockviewComponent {
    return new DockviewComponent(container, {
        createComponent(options) {
            switch (options.name) {
                case 'default':
                    return new PanelContentPartTest(options.id, options.name);
                default:
                    throw new Error(`unsupported`);
            }
        },
    });
}

describe('sizeMode', () => {
    let container: HTMLElement;
    let dockview: DockviewComponent;

    beforeEach(() => {
        container = document.createElement('div');
        dockview = createDockview(container);
    });

    describe('getGroupSizeMode / setGroupSizeMode API', () => {
        test('default mode is fixed for a newly created group', () => {
            dockview.layout(1000, 500);

            const panel = dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            expect(dockview.getGroupSizeMode(panel.group.id)).toBe('fixed');
        });

        test('toggle fixed -> auto -> fixed', () => {
            dockview.layout(1000, 500);

            const panel = dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });
            const groupId = panel.group.id;

            dockview.setGroupSizeMode(groupId, 'auto');
            expect(dockview.getGroupSizeMode(groupId)).toBe('auto');

            dockview.setGroupSizeMode(groupId, 'fixed');
            expect(dockview.getGroupSizeMode(groupId)).toBe('fixed');
        });
    });

    describe('serialization (toJSON / fromJSON)', () => {
        test('toJSON includes autoSizeGroups, groupInitialSizes, panelInitialSizes when populated', () => {
            dockview.layout(1000, 500);

            dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            const panel2 = dockview.addPanel({
                id: 'panel2',
                component: 'default',
                initialWidth: 300,
                position: {
                    referencePanel: 'panel1',
                    direction: 'right',
                },
            });

            dockview.setGroupSizeMode(panel2.group.id, 'auto');

            const json = dockview.toJSON() as any;

            expect(json.autoSizeGroups).toContain(panel2.group.id);
            expect(json.groupInitialSizes[panel2.group.id]).toEqual({
                width: 300,
                height: undefined,
            });
            expect(json.panelInitialSizes['panel2']).toEqual({
                width: 300,
                height: undefined,
            });
        });

        test('toJSON omits sizeMode fields when no initialWidth/Height and no auto groups', () => {
            dockview.layout(1000, 500);

            dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            const json = dockview.toJSON() as any;

            expect(json.autoSizeGroups).toBeUndefined();
            expect(json.groupInitialSizes).toBeUndefined();
            expect(json.panelInitialSizes).toBeUndefined();
        });

        test('round-trip: fromJSON(toJSON()) preserves sizeMode and initial sizes for each group', () => {
            dockview.layout(1000, 500);

            const p1 = dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });
            const p2 = dockview.addPanel({
                id: 'panel2',
                component: 'default',
                initialWidth: 250,
                position: {
                    referencePanel: 'panel1',
                    direction: 'right',
                },
            });

            const group1Id = p1.group.id;
            const group2Id = p2.group.id;

            dockview.setGroupSizeMode(group1Id, 'auto');

            const json = dockview.toJSON();

            const dockview2 = createDockview(document.createElement('div'));
            dockview2.fromJSON(json);
            dockview2.layout(1000, 500);

            // sizeMode is preserved per group
            expect(dockview2.getGroupSizeMode(group1Id)).toBe('auto');
            expect(dockview2.getGroupSizeMode(group2Id)).toBe('fixed');

            // initial sizes values are preserved exactly
            const json2 = dockview2.toJSON() as any;
            expect(json2.panelInitialSizes['panel2']).toEqual({
                width: 250,
                height: undefined,
            });
            expect(json2.groupInitialSizes[group2Id]).toEqual({
                width: 250,
                height: undefined,
            });
        });
    });

    describe('initial sizes tracking', () => {
        test('addPanel with initialWidth actually sizes the group', () => {
            dockview.layout(600, 500);

            dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            const p2 = dockview.addPanel({
                id: 'panel2',
                component: 'default',
                initialWidth: 200,
                position: {
                    referencePanel: 'panel1',
                    direction: 'right',
                },
            });

            expect(p2.api.width).toBe(200);
            expect(dockview.getGroupPanel('panel1')!.api.width).toBe(400);
        });

        test('addPanel as tab (center) stores panelInitialSizes but does NOT create groupInitialSizes', () => {
            dockview.layout(1000, 500);

            dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            // Adding as a tab to the same group
            dockview.addPanel({
                id: 'panel2',
                component: 'default',
                initialWidth: 300,
            });

            const json = dockview.toJSON() as any;

            // panelInitialSizes stores the value for later DnD use
            expect(json.panelInitialSizes['panel2']).toEqual({
                width: 300,
                height: undefined,
            });
            // No groupInitialSizes because no new group was created
            expect(json.groupInitialSizes).toBeUndefined();
        });

        test('addPanel with initialHeight in vertical split', () => {
            dockview.layout(500, 600);

            dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            const p2 = dockview.addPanel({
                id: 'panel2',
                component: 'default',
                initialHeight: 200,
                position: {
                    referencePanel: 'panel1',
                    direction: 'below',
                },
            });

            expect(p2.api.height).toBe(200);
            expect(dockview.getGroupPanel('panel1')!.api.height).toBe(400);
        });
    });

    describe('layout() applies pending sizes', () => {
        test('addGroup with absolute direction: pending sizes applied on layout', () => {
            dockview.layout(1000, 500);

            dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            const group = dockview.addGroup({
                direction: 'right',
                initialWidth: 300,
            });

            // Before layout(), the group was created via orthogonalize — width
            // is whatever splitview assigned. Pending sizes are not yet applied.
            const widthBeforeLayout = group.api.width;
            expect(widthBeforeLayout).not.toBe(300);

            // layout() applies pending sizes via setSize()
            dockview.layout(1000, 500);

            expect(group.api.width).toBe(300);
        });

        test('pending sizes survive layout(width=0) and are applied on next real layout', () => {
            dockview.layout(1000, 500);

            dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            const group = dockview.addGroup({
                direction: 'right',
                initialWidth: 300,
            });

            // layout(0) skips pending size application (guard: width > 0)
            // but does NOT consume them — they remain pending
            dockview.layout(0, 500);

            // If pending sizes had been consumed at width=0, this next layout
            // would NOT apply them. Verify they survive:
            dockview.layout(1000, 500);

            expect(group.api.width).toBe(300);
        });
    });

    describe('cleanup', () => {
        test('removeGroup cleans up groupInitialSizes and autoSizeGroups', () => {
            dockview.layout(1000, 500);

            dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            const group = dockview.addGroup({
                referencePanel: 'panel1',
                direction: 'right',
                initialWidth: 300,
            });

            dockview.setGroupSizeMode(group.id, 'auto');

            let json = dockview.toJSON() as any;
            expect(json.groupInitialSizes[group.id]).toBeDefined();
            expect(json.autoSizeGroups).toContain(group.id);

            dockview.removeGroup(group);

            json = dockview.toJSON() as any;
            if (json.groupInitialSizes) {
                expect(json.groupInitialSizes[group.id]).toBeUndefined();
            }
            if (json.autoSizeGroups) {
                expect(json.autoSizeGroups).not.toContain(group.id);
            }
        });

        test('removePanel cleans up panelInitialSizes', () => {
            dockview.layout(1000, 500);

            const panel = dockview.addPanel({
                id: 'panel1',
                component: 'default',
                initialWidth: 200,
            });

            dockview.addPanel({
                id: 'panel2',
                component: 'default',
            });

            let json = dockview.toJSON() as any;
            expect(json.panelInitialSizes['panel1']).toBeDefined();

            dockview.removePanel(panel);

            json = dockview.toJSON() as any;
            if (json.panelInitialSizes) {
                expect(json.panelInitialSizes['panel1']).toBeUndefined();
            }
        });

        test('clear() empties all sizeMode state', () => {
            dockview.layout(1000, 500);

            dockview.addPanel({
                id: 'panel1',
                component: 'default',
                initialWidth: 200,
            });

            const p2 = dockview.addPanel({
                id: 'panel2',
                component: 'default',
                initialWidth: 300,
                position: {
                    referencePanel: 'panel1',
                    direction: 'right',
                },
            });

            dockview.setGroupSizeMode(p2.group.id, 'auto');

            dockview.clear();

            const json = dockview.toJSON() as any;
            expect(json.panelInitialSizes).toBeUndefined();
            expect(json.groupInitialSizes).toBeUndefined();
            expect(json.autoSizeGroups).toBeUndefined();
        });
    });

    describe('size restoration after DnD (_restoreGroupSizes)', () => {
        // _restoreGroupSizes is triggered via requestAnimationFrame when
        // _onDidMovePanel fires. The actual DnD code path goes through
        // moveGroupOrPanel (with panelId), NOT moveGroup.

        beforeEach(() => {
            jest.useFakeTimers();
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        test('fixed group width is restored after a panel drop removes a neighbor group', () => {
            dockview.layout(600, 500);

            const p1 = dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            const p2 = dockview.addPanel({
                id: 'panel2',
                component: 'default',
                initialWidth: 200,
                position: {
                    referencePanel: 'panel1',
                    direction: 'right',
                },
            });

            const p3 = dockview.addPanel({
                id: 'panel3',
                component: 'default',
                position: {
                    referencePanel: 'panel2',
                    direction: 'right',
                },
            });

            // 3 groups of 200px each (600/3)
            expect(p2.api.width).toBe(200);

            const group1 = p1.group;
            const group2 = p2.group;
            const group3 = p3.group;

            // Drop panel3 into group1 as a tab.
            // group3 had only 1 panel → it's removed → splitview rebalances to 300/300.
            // _onDidMovePanel fires → _restoreGroupSizes via rAF.
            dockview.moveGroupOrPanel({
                from: { groupId: group3.id, panelId: 'panel3' },
                to: { group: group1, position: 'center' },
            });

            // Before rAF: splitview redistributed evenly (300/300)
            expect(group2.api.width).toBe(300);

            jest.runAllTimers();

            // After rAF: fixed group2 is restored to its initialWidth of 200
            expect(group2.api.width).toBe(200);
            expect(group1.api.width).toBe(400);
        });

        test('fixed group is restored but auto group is NOT — in the same layout', () => {
            dockview.layout(900, 500);

            const p1 = dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            const p2 = dockview.addPanel({
                id: 'panel2',
                component: 'default',
                initialWidth: 200,
                position: {
                    referencePanel: 'panel1',
                    direction: 'right',
                },
            });

            const p3 = dockview.addPanel({
                id: 'panel3',
                component: 'default',
                initialWidth: 200,
                position: {
                    referencePanel: 'panel2',
                    direction: 'right',
                },
            });

            const p4 = dockview.addPanel({
                id: 'panel4',
                component: 'default',
                position: {
                    referencePanel: 'panel3',
                    direction: 'right',
                },
            });

            // 4 groups: g1, g2 (fixed 200), g3 (auto 200), g4
            const group1 = p1.group;
            const group2 = p2.group;
            const group3 = p3.group;
            const group4 = p4.group;

            // g2 stays fixed (default), g3 switched to auto
            dockview.setGroupSizeMode(group3.id, 'auto');

            // Drop panel4 into group1 → group4 removed → 3 groups rebalance
            dockview.moveGroupOrPanel({
                from: { groupId: group4.id, panelId: 'panel4' },
                to: { group: group1, position: 'center' },
            });

            // Before rAF: all 3 groups redistributed (900 / 3 = 300 each)
            expect(group2.api.width).toBe(300);
            expect(group3.api.width).toBe(300);

            jest.runAllTimers();

            // After rAF: fixed group2 restored to 200.
            // The 100px freed (300→200) are redistributed by splitview's relayout
            // to the non-specified views. g3 (auto) absorbs extra space instead
            // of snapping back to 200 — proving auto mode works.
            expect(group2.api.width).toBe(200);
            expect(group3.api.width).not.toBe(200);
            expect(group1.api.width + group3.api.width).toBe(700);
        });

        test('panelInitialSizes fallback: panel added as tab, then dragged to new split', () => {
            dockview.layout(600, 500);

            dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            // panel2 is added as a tab in the same group (no groupInitialSizes created)
            // but panelInitialSizes stores {width:200} for later DnD use
            dockview.addPanel({
                id: 'panel2',
                component: 'default',
                initialWidth: 200,
            });

            // Confirm: no groupInitialSizes exist at this point
            const jsonBefore = dockview.toJSON() as any;
            expect(jsonBefore.groupInitialSizes).toBeUndefined();
            expect(jsonBefore.panelInitialSizes['panel2'].width).toBe(200);

            const sourceGroup = dockview.getGroupPanel('panel1')!.group;

            // Simulate DnD: drop panel2 to the right of panel1 → creates a new group
            dockview.moveGroupOrPanel({
                from: { groupId: sourceGroup.id, panelId: 'panel2' },
                to: { group: sourceGroup, position: 'right' },
            });

            const panel2Group = dockview.getGroupPanel('panel2')!.group;

            // The new group has no groupInitialSizes entry
            const jsonAfterMove = dockview.toJSON() as any;
            if (jsonAfterMove.groupInitialSizes) {
                expect(
                    jsonAfterMove.groupInitialSizes[panel2Group.id]
                ).toBeUndefined();
            }

            jest.runAllTimers();

            // _restoreGroupSizes falls back to panelInitialSizes['panel2']
            expect(panel2Group.api.width).toBe(200);
            expect(sourceGroup.api.width).toBe(400);
        });

        test('restored size is capped at floor(parentSize / 2)', () => {
            dockview.layout(400, 500);

            const p1 = dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            const p2 = dockview.addPanel({
                id: 'panel2',
                component: 'default',
                initialWidth: 350,
                position: {
                    referencePanel: 'panel1',
                    direction: 'right',
                },
            });

            const p3 = dockview.addPanel({
                id: 'panel3',
                component: 'default',
                position: {
                    referencePanel: 'panel2',
                    direction: 'right',
                },
            });

            const group1 = p1.group;
            const group2 = p2.group;
            const group3 = p3.group;

            dockview.moveGroupOrPanel({
                from: { groupId: group3.id, panelId: 'panel3' },
                to: { group: group1, position: 'center' },
            });

            jest.runAllTimers();

            // initialWidth was 350, but _restoreGroupSizes caps at floor(parentSize / 2).
            // parentSize = 400 → cap = floor(400/2) = 200
            expect(group2.api.width).toBe(200);
            expect(group1.api.width).toBe(200);
        });

        test('fixed group height is restored in vertical layout', () => {
            dockview.layout(500, 600);

            const p1 = dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            const p2 = dockview.addPanel({
                id: 'panel2',
                component: 'default',
                initialHeight: 200,
                position: {
                    referencePanel: 'panel1',
                    direction: 'below',
                },
            });

            const p3 = dockview.addPanel({
                id: 'panel3',
                component: 'default',
                position: {
                    referencePanel: 'panel2',
                    direction: 'below',
                },
            });

            expect(p2.api.height).toBe(200);

            const group1 = p1.group;
            const group2 = p2.group;
            const group3 = p3.group;

            dockview.moveGroupOrPanel({
                from: { groupId: group3.id, panelId: 'panel3' },
                to: { group: group1, position: 'center' },
            });

            // Before rAF: redistributed to 300/300
            expect(group2.api.height).toBe(300);

            jest.runAllTimers();

            // After rAF: fixed group2 height restored to 200
            expect(group2.api.height).toBe(200);
            expect(group1.api.height).toBe(400);
        });
    });

    describe('full scenario: serialize → deserialize → DnD → restore', () => {
        beforeEach(() => {
            jest.useFakeTimers();
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        test('sizes survive serialization round-trip and are restored after DnD', () => {
            dockview.layout(600, 500);

            dockview.addPanel({
                id: 'panel1',
                component: 'default',
            });

            dockview.addPanel({
                id: 'panel2',
                component: 'default',
                initialWidth: 200,
                position: {
                    referencePanel: 'panel1',
                    direction: 'right',
                },
            });

            // Serialize and restore into a new instance
            const json = dockview.toJSON();

            const dockview2 = createDockview(document.createElement('div'));
            dockview2.fromJSON(json);
            dockview2.layout(600, 500);

            // Add a third panel in the restored instance
            const p3 = dockview2.addPanel({
                id: 'panel3',
                component: 'default',
                position: {
                    referencePanel: 'panel2',
                    direction: 'right',
                },
            });

            const group1 = dockview2.getGroupPanel('panel1')!.group;
            const group2 = dockview2.getGroupPanel('panel2')!.group;
            const group3 = p3.group;

            // Drop panel3 into group1 → group3 removed → rebalance
            dockview2.moveGroupOrPanel({
                from: { groupId: group3.id, panelId: 'panel3' },
                to: { group: group1, position: 'center' },
            });

            expect(group2.api.width).toBe(300);

            jest.runAllTimers();

            // The initial sizes from the original instance survived serialization
            // and are used by _restoreGroupSizes in the new instance
            expect(group2.api.width).toBe(200);
            expect(group1.api.width).toBe(400);
        });
    });

    describe('user scenario: editor + fixed sidebar + extra panel DnD', () => {
        // Reproduces the real UX flow:
        // 1. App loads with editor (auto) + sidebar (fixed 300px, 4 tabs)
        // 2. User clicks "add extra panel" → new tab appears next to editor
        // 3. User drags extra tab to the right of editor → 3 groups now
        //    editor should shrink, extra=500px, sidebar still=300px
        // 4. User clicks "reset" → back to initial state

        const VIEWPORT_WIDTH = 1200;
        const VIEWPORT_HEIGHT = 800;
        const SIDEBAR_WIDTH = 300;
        const EXTRA_WIDTH = 500;

        beforeEach(() => {
            jest.useFakeTimers();
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        function buildInitialLayout(dv: DockviewComponent) {
            // Step 1: add main editor panel
            dv.addPanel({
                id: 'editor',
                component: 'default',
                title: 'Editor',
            });

            // Step 2: add fixed sidebar group to the right with 4 tabs
            const sideGroup = dv.addGroup({
                referencePanel: 'editor',
                direction: 'right',
                initialWidth: SIDEBAR_WIDTH,
            });
            dv.setGroupSizeMode(sideGroup.id, 'fixed');

            for (const id of ['panel-a', 'panel-b', 'panel-c', 'panel-d']) {
                dv.addPanel({
                    id,
                    component: 'default',
                    position: { referenceGroup: sideGroup.id },
                });
            }

            return sideGroup;
        }

        test('initial layout: editor takes remaining space, sidebar is 300px', () => {
            dockview.layout(VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

            const sideGroup = buildInitialLayout(dockview);

            dockview.layout(VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

            expect(sideGroup.api.width).toBe(SIDEBAR_WIDTH);
            expect(dockview.getGroupPanel('editor')!.api.width).toBe(
                VIEWPORT_WIDTH - SIDEBAR_WIDTH
            );
            expect(dockview.getGroupSizeMode(sideGroup.id)).toBe('fixed');
        });

        test('add extra panel as tab, drag to split → sidebar stays fixed', () => {
            dockview.layout(VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

            const sideGroup = buildInitialLayout(dockview);

            dockview.layout(VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

            // User clicks "add extra panel" → added as tab next to editor
            dockview.addPanel({
                id: 'extra',
                component: 'default',
                position: { referencePanel: 'editor', direction: 'within' },
                initialWidth: EXTRA_WIDTH,
            });

            // Extra is a tab in editor's group — no layout change yet
            const editorGroup = dockview.getGroupPanel('editor')!.group;
            const extraPanel = dockview.getGroupPanel('extra')!;
            expect(extraPanel.group).toBe(editorGroup);
            expect(sideGroup.api.width).toBe(SIDEBAR_WIDTH);

            // User drags extra tab to the right snap zone of editor group
            // This splits editor's group: editor | extra | sidebar
            dockview.moveGroupOrPanel({
                from: { groupId: editorGroup.id, panelId: 'extra' },
                to: { group: editorGroup, position: 'right' },
            });

            jest.runAllTimers();

            // After DnD + restore:
            // - sidebar (fixed) stays at 300px
            // - extra panel gets its initialWidth of 500px (via panelInitialSizes fallback)
            // - editor shrinks to fill the rest
            const extraGroup = dockview.getGroupPanel('extra')!.group;

            expect(sideGroup.api.width).toBe(SIDEBAR_WIDTH);
            expect(extraGroup.api.width).toBe(EXTRA_WIDTH);
            expect(dockview.getGroupPanel('editor')!.api.width).toBe(
                VIEWPORT_WIDTH - SIDEBAR_WIDTH - EXTRA_WIDTH
            );
        });

        test('reset rebuilds initial layout correctly', () => {
            dockview.layout(VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

            const sideGroup = buildInitialLayout(dockview);

            dockview.layout(VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

            // Add extra and dock it
            dockview.addPanel({
                id: 'extra',
                component: 'default',
                position: { referencePanel: 'editor', direction: 'within' },
                initialWidth: EXTRA_WIDTH,
            });

            const editorGroup = dockview.getGroupPanel('editor')!.group;
            dockview.moveGroupOrPanel({
                from: { groupId: editorGroup.id, panelId: 'extra' },
                to: { group: editorGroup, position: 'right' },
            });
            jest.runAllTimers();

            // Verify we're in a 3-group state
            expect(dockview.groups.length).toBe(3);

            // Reset: clear + rebuild (same as test app's reset button)
            dockview.clear();

            const json = dockview.toJSON() as any;
            expect(json.panelInitialSizes).toBeUndefined();
            expect(json.groupInitialSizes).toBeUndefined();
            expect(json.autoSizeGroups).toBeUndefined();

            const newSideGroup = buildInitialLayout(dockview);
            dockview.layout(VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

            // Back to initial 2-group state
            expect(dockview.groups.length).toBe(2);
            expect(newSideGroup.api.width).toBe(SIDEBAR_WIDTH);
            expect(dockview.getGroupPanel('editor')!.api.width).toBe(
                VIEWPORT_WIDTH - SIDEBAR_WIDTH
            );
            expect(dockview.getGroupSizeMode(newSideGroup.id)).toBe('fixed');
        });
    });
});
