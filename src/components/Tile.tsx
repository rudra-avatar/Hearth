import {Component} from 'preact';
import {TIMING} from '../config/constants';
import {log} from '../lib/log';
import {CheckMark, Glyph, SourceGlyph, type GlyphName} from './Glyph';
import {iconPath} from '../lib/sourceicons';
import {monoFor, monoIconsOn, monoVersion} from '../lib/monoicon';

/** Everything a tile needs to draw itself; rows and grids build these from app/input data. */
export interface TileModel {
	key: string;
	label: string;
	/** full-bleed artwork (app icons) */
	imageUrl?: string;
	/** LG's grey line-art input icons, drawn smaller and lightened */
	glyphImageUrl?: string;
	/** picture held back on purpose for a moment (P67): draw an empty tile, not the letter */
	pending?: boolean;
	/** a source's icon (an id from lib/sourceicons.ts) */
	sourceIcon?: string;
	/** built-in vector icon */
	glyph?: GlyphName;
	/** monogram background when there is no artwork */
	color?: string;
	/** an input with nothing plugged in: drawn greyed out (P62) */
	disconnected?: boolean;
	/** a small second line under the name ("Not connected", or the connected device's name) */
	note?: string;
}

interface Props {
	model: TileModel;
	focused: boolean;
	/** picked up in re-order mode */
	lifted?: boolean;
	/** move mode: the picked-up tile shows left/right arrows; an arrow dims where the tile cannot go on */
	arrows?: {left: boolean; right: boolean};
	/** shown with a tick badge (settings picker) */
	checked?: boolean;
	/** greyed out (settings picker: not on the home screen) */
	dimmed?: boolean;
	/** optional tile index passed back to index-based callbacks (avoids per-tile closure churn in Row) */
	index?: number;
	onHover?: (e: MouseEvent) => void;
	onActivate?: () => void;
	/** 2.3.2 p5b: the Magic Remote pointer held on the tile (home row only) */
	onHold?: () => void;
	onHoverIndex?: (index: number, e: MouseEvent) => void;
	onActivateIndex?: (index: number) => void;
	onHoldIndex?: (index: number) => void;
}

function sameArrows (a?: {left: boolean; right: boolean}, b?: {left: boolean; right: boolean}): boolean {
	return a === b || !!a && !!b && a.left === b.left && a.right === b.right;
}

/** A class so a tile can skip its redraw: moving the highlight changes two tiles, not all of them. The handlers are
 *  read from the latest props when they run, so skipping a redraw never leaves an old closure behind. */
export class Tile extends Component<Props> {
	private monoSeen = monoVersion();
	private again = () => { this.forceUpdate(); };

	shouldComponentUpdate (next: Props): boolean {
		const a = this.props.model;
		const b = next.model;
		if (this.monoSeen !== monoVersion()) return true;
		return this.props.focused !== next.focused || this.props.lifted !== next.lifted || !sameArrows(this.props.arrows, next.arrows) || this.props.checked !== next.checked || this.props.dimmed !== next.dimmed ||
			a !== b && (a.key !== b.key || a.label !== b.label || a.imageUrl !== b.imageUrl || a.glyphImageUrl !== b.glyphImageUrl || a.sourceIcon !== b.sourceIcon || a.glyph !== b.glyph || a.color !== b.color || a.disconnected !== b.disconnected || a.pending !== b.pending || a.note !== b.note);
	}

	private hover = (e: MouseEvent) => {
		if (this.props.onHoverIndex && this.props.index !== undefined) this.props.onHoverIndex(this.props.index, e);
		else if (this.props.onHover) this.props.onHover(e);
	};
	// 2.3.2 p5b: pointer hold. Only a TV that reports the press when OK goes down gets it; one that sends press and release together behaves as before.
	// The two log lines show which it is.
	private holdTimer = 0;
	private downAt = 0;
	private held = false;
	private cancelHold = () => { window.clearTimeout(this.holdTimer); this.holdTimer = 0; };
	private down = (e: MouseEvent) => {
		this.cancelHold();
		this.held = false;
		if ((!this.props.onHold && !this.props.onHoldIndex) || e.button) return;
		this.downAt = Date.now();
		this.holdTimer = window.setTimeout(() => {
			this.held = true;
			log('pointer: hold on a tile');
			if (this.props.onHoldIndex && this.props.index !== undefined) this.props.onHoldIndex(this.props.index);
			else if (this.props.onHold) this.props.onHold();
		}, TIMING.pointerHoldMs);
	};
	private activate = () => {
		this.cancelHold();
		if (this.held) { this.held = false; return; }          // the release after a hold does not open the app
		if (this.props.onHold || this.props.onHoldIndex) log(`pointer: click, ${this.downAt ? Date.now() - this.downAt + ' ms after the press' : 'no press seen'}`);
		this.downAt = 0;
		if (this.props.onActivateIndex && this.props.index !== undefined) this.props.onActivateIndex(this.props.index);
		else if (this.props.onActivate) this.props.onActivate();
	};
	componentWillUnmount () { this.cancelHold(); }

	render () {
		const {model, focused, lifted, checked, dimmed, arrows} = this.props;
		this.monoSeen = monoVersion();
		const mono = monoIconsOn() && model.imageUrl ? monoFor(model.imageUrl, this.again) : null;
		const classes = ['tile', focused && 'tile--focused', lifted && 'tile--lifted', arrows && 'tile--moving', (dimmed || model.disconnected) && 'tile--dimmed', model.note && 'tile--noted'].filter(Boolean).join(' ');
		return (
			<div class={classes} onMouseEnter={this.hover} onMouseDown={this.down} onMouseUp={this.cancelHold} onMouseLeave={this.cancelHold} onClick={this.activate}>
				<div class="tile__frame">
				<div class="tile__box" style={model.color && !model.imageUrl ? {background: model.color} : undefined}>
					{model.imageUrl
						? (mono ? <div class="tile__mono" style={`-webkit-mask-image:url("${mono}")`} /> : <img class="tile__image" src={model.imageUrl} alt="" />)
						: model.sourceIcon
							? <SourceGlyph path={iconPath(model.sourceIcon)} />
						: model.glyphImageUrl
							? <img class="tile__image tile__image--glyph" src={model.glyphImageUrl} alt="" />
							: model.glyph
								? <Glyph name={model.glyph} />
								: model.pending ? null : <div class="tile__monogram">{model.label.charAt(0).toUpperCase()}</div>}
					{checked && <div class="tile__badge"><CheckMark /></div>}
				</div>
				<div class="tile__ring" />
				{arrows && <svg class={`tile__arrow tile__arrow--left${arrows.left ? '' : ' tile__arrow--off'}`} viewBox="0 0 24 24"><path d="M15 4 L7 12 L15 20 Z" /></svg>}
				{arrows && <svg class={`tile__arrow tile__arrow--right${arrows.right ? '' : ' tile__arrow--off'}`} viewBox="0 0 24 24"><path d="M9 4 L17 12 L9 20 Z" /></svg>}
				</div>
				<div class="tile__label">{model.label}{model.note && <span class="tile__note">{model.note}</span>}</div>
			</div>
		);
	}
}
