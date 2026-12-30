( function () {
	'use strict';

	var l10n = window.wpPdfEmbedL10n || {};
	var icons = { previous: '&#9664;', next: '&#9654;', zoomOut: '&#8722;', zoomIn: '&#43;', download: '&#8681;', search: '&#128269;', fullscreen: '&#9974;' };
	var viewerCount = 0;

	function text( key, fallback ) { return l10n[ key ] || fallback; }

	function makeButton( className, label, icon ) {
		var control = document.createElement( 'button' );
		control.type = 'button';
		control.className = 'wp-pdf-embed__button ' + className;
		control.setAttribute( 'aria-label', label );
		control.setAttribute( 'title', label );
		control.innerHTML = '<span aria-hidden="true">' + icon + '</span>';
		return control;
	}

	function makeLink( className, label, icon, url, download ) {
		var control = document.createElement( 'a' );
		control.className = 'wp-pdf-embed__button ' + className;
		control.href = url;
		control.target = '_blank';
		control.rel = 'noopener noreferrer';
		control.setAttribute( 'aria-label', label );
		control.setAttribute( 'title', label );
		if ( download ) { control.setAttribute( 'download', '' ); }
		control.innerHTML = '<span aria-hidden="true">' + icon + '</span>';
		return control;
	}

	function safeExternalUrl( value ) {
		try {
			var parsed = new URL( value, window.location.href );
			return [ 'http:', 'https:', 'mailto:', 'tel:' ].indexOf( parsed.protocol ) !== -1 ? parsed.href : '';
		} catch ( error ) {
			return '';
		}
	}

	function Viewer( container ) {
		this.container = container;
		this.id = 'wp-pdf-embed-viewer-' + ( ++viewerCount );
		this.url = container.getAttribute( 'data-url' );
		this.pageNumber = parseInt( container.getAttribute( 'data-page' ), 10 ) || 1;
		this.continuous = container.getAttribute( 'data-continuous' ) === 'true';
		this.showToolbar = container.getAttribute( 'data-toolbar' ) === 'true';
		this.scaleMultiplier = 1;
		this.pageViews = [];
		this.nearby = new Set();
		this.pending = new Set();
		this.activeRenders = 0;
		this.pdf = null;
		this.searchMatches = [];
		this.searchIndex = -1;
		this.build();
		this.load();
	}

	Viewer.prototype.build = function () {
		var self = this;
		this.alternatives = this.container.querySelector( '.wp-pdf-embed__alternatives' );
		if ( ! this.alternatives ) {
			// A cached page can still contain viewer markup from an earlier version.
			this.alternatives = document.createElement( 'div' );
			this.alternatives.className = 'wp-pdf-embed__alternatives';
			var original = document.createElement( 'a' );
			original.className = 'wp-pdf-embed__open';
			original.href = safeExternalUrl( this.url );
			original.target = '_blank';
			original.rel = 'noopener noreferrer';
			original.textContent = text( 'open', 'Open original PDF (new tab)' );
			this.alternatives.appendChild( original );
			this.container.replaceChildren( this.alternatives );
		}
		this.readText = document.createElement( 'button' );
		this.readText.type = 'button';
		this.readText.className = 'wp-pdf-embed__text-toggle';
		this.readText.textContent = text( 'readText', 'Read PDF text' );
		this.readText.setAttribute( 'aria-expanded', 'false' );
		this.readText.setAttribute( 'aria-controls', this.id + '-text' );
		this.readText.hidden = true;
		this.alternatives.appendChild( this.readText );

		this.toolbar = document.createElement( 'div' );
		this.toolbar.className = 'wp-pdf-embed__toolbar';
		this.toolbar.setAttribute( 'role', 'group' );
		this.toolbar.setAttribute( 'aria-label', text( 'pageControls', 'PDF controls' ) );
		this.toolbar.hidden = true;
		this.previousButton = makeButton( 'wp-pdf-embed__previous', text( 'previousPage', 'Previous page' ), icons.previous );
		this.nextButton = makeButton( 'wp-pdf-embed__next', text( 'nextPage', 'Next page' ), icons.next );
		this.zoomOutButton = makeButton( 'wp-pdf-embed__zoom-out', text( 'zoomOut', 'Zoom out' ), icons.zoomOut );
		this.zoomInButton = makeButton( 'wp-pdf-embed__zoom-in', text( 'zoomIn', 'Zoom in' ), icons.zoomIn );
		this.searchButton = makeButton( 'wp-pdf-embed__search-toggle', text( 'search', 'Search document' ), icons.search );
		this.searchButton.setAttribute( 'aria-expanded', 'false' );
		this.searchButton.setAttribute( 'aria-controls', this.id + '-search' );
		this.fullscreenButton = makeButton( 'wp-pdf-embed__fullscreen', text( 'fullscreen', 'Full screen' ), icons.fullscreen );
		this.fullscreenButton.hidden = true;
		this.pageInput = document.createElement( 'input' );
		this.pageInput.className = 'wp-pdf-embed__page-input';
		this.pageInput.type = 'number';
		this.pageInput.min = '1';
		this.pageInput.value = String( this.pageNumber );
		this.pageInput.setAttribute( 'aria-label', text( 'page', 'Page' ) );
		this.pageInput.setAttribute( 'aria-describedby', this.id + '-page-count' );
		this.pageCount = document.createElement( 'span' );
		this.pageCount.id = this.id + '-page-count';
		this.pageCount.className = 'wp-pdf-embed__page-count';
		this.pageCount.textContent = text( 'of', 'of' ) + ' –';
		this.pageError = document.createElement( 'span' );
		this.pageError.className = 'wp-pdf-embed__page-error';
		this.pageError.id = this.id + '-page-error';
		this.pageError.setAttribute( 'role', 'status' );

		[ this.previousButton, this.pageInput, this.pageCount, this.nextButton, this.zoomOutButton, this.zoomInButton ].forEach( function ( control ) { self.toolbar.appendChild( control ); } );
		if ( this.container.getAttribute( 'data-search' ) === 'true' ) { this.toolbar.appendChild( this.searchButton ); }
		if ( this.container.getAttribute( 'data-download' ) === 'true' ) {
			this.downloadLink = makeLink( 'wp-pdf-embed__download', text( 'download', 'Download PDF' ), icons.download, this.url, true );
			this.toolbar.appendChild( this.downloadLink );
		}
		this.toolbar.appendChild( this.pageError );
		this.alternatives.appendChild( this.fullscreenButton );

		this.searchBar = document.createElement( 'form' );
		this.searchBar.id = this.id + '-search';
		this.searchBar.className = 'wp-pdf-embed__search';
		this.searchBar.hidden = true;
		this.searchInput = document.createElement( 'input' );
		this.searchInput.type = 'search';
		this.searchInput.className = 'wp-pdf-embed__search-input';
		this.searchInput.placeholder = text( 'searchPlaceholder', 'Search in PDF…' );
		this.searchInput.setAttribute( 'aria-label', this.searchInput.placeholder );
		this.searchPrevious = makeButton( 'wp-pdf-embed__search-previous', text( 'previousMatch', 'Previous match' ), icons.previous );
		this.searchNext = makeButton( 'wp-pdf-embed__search-next', text( 'nextMatch', 'Next match' ), icons.next );
		this.searchStatus = document.createElement( 'span' );
		this.searchStatus.className = 'wp-pdf-embed__search-status';
		this.searchStatus.setAttribute( 'role', 'status' );
		[ this.searchInput, this.searchPrevious, this.searchNext, this.searchStatus ].forEach( function ( control ) { self.searchBar.appendChild( control ); } );

		this.viewport = document.createElement( 'div' );
		this.viewport.className = 'wp-pdf-embed__viewport';
		this.viewport.setAttribute( 'role', 'group' );
		this.viewport.setAttribute( 'aria-label', text( 'pdfPages', 'PDF pages' ) );
		this.viewport.hidden = true;
		this.pages = document.createElement( 'div' );
		this.pages.className = 'wp-pdf-embed__pages';
		this.textPanel = document.createElement( 'div' );
		this.textPanel.id = this.id + '-text';
		this.textPanel.className = 'wp-pdf-embed__text';
		this.textPanel.hidden = true;
		this.liveStatus = document.createElement( 'div' );
		this.liveStatus.className = 'wp-pdf-embed__live-status';
		this.liveStatus.setAttribute( 'role', 'status' );
		this.status = document.createElement( 'div' );
		this.status.className = 'wp-pdf-embed__status';
		this.status.setAttribute( 'role', 'status' );
		this.mobilePrompt = document.createElement( 'button' );
		this.mobilePrompt.type = 'button';
		this.mobilePrompt.className = 'wp-pdf-embed__mobile-prompt';
		this.mobilePrompt.textContent = this.container.getAttribute( 'data-mobile-text' ) || 'View PDF full screen';
		this.mobilePrompt.hidden = true;
		this.alternatives.appendChild( this.mobilePrompt );
		this.viewport.append( this.pages, this.textPanel );
		this.container.append( this.status, this.liveStatus, this.toolbar, this.searchBar, this.viewport );
		this.container.classList.add( 'wp-pdf-embed--enhanced' );

		this.previousButton.addEventListener( 'click', function () { self.changePage( self.pageNumber - 1 ); } );
		this.nextButton.addEventListener( 'click', function () { self.changePage( self.pageNumber + 1 ); } );
		this.zoomOutButton.addEventListener( 'click', function () { self.zoom( -0.15 ); } );
		this.zoomInButton.addEventListener( 'click', function () { self.zoom( 0.15 ); } );
		this.pageInput.addEventListener( 'change', function () { self.submitPageNumber(); } );
		this.pageInput.addEventListener( 'keydown', function ( event ) {
			if ( event.key === 'Enter' ) { event.preventDefault(); self.submitPageNumber(); }
		} );
		this.searchButton.addEventListener( 'click', function () { self.toggleSearch(); } );
		this.searchBar.addEventListener( 'keydown', function ( event ) {
			if ( event.key === 'Escape' ) { event.preventDefault(); self.toggleSearch(); }
		} );
		this.searchBar.addEventListener( 'submit', function ( event ) { event.preventDefault(); self.findNext( 1 ); } );
		this.searchInput.addEventListener( 'input', function () { window.clearTimeout( self.searchTimer ); self.searchTimer = window.setTimeout( function () { self.performSearch(); }, 250 ); } );
		this.searchPrevious.addEventListener( 'click', function () { self.findNext( -1 ); } );
		this.searchNext.addEventListener( 'click', function () { self.findNext( 1 ); } );
		this.readText.addEventListener( 'click', function () { self.toggleText(); } );
		this.fullscreenButton.addEventListener( 'click', function () { self.toggleFullscreen( self.fullscreenButton ); } );
		this.mobilePrompt.addEventListener( 'click', function () { self.toggleFullscreen( self.mobilePrompt ); } );
		if ( this.downloadLink ) { this.downloadLink.addEventListener( 'click', function () { self.track( 'download' ); } ); }
		this.viewport.addEventListener( 'scroll', function () { self.handleScroll(); }, { passive: true } );
		document.addEventListener( 'fullscreenchange', function () { self.fullscreenChanged(); } );
		if ( window.ResizeObserver ) {
			this.resizeObserver = new ResizeObserver( function () { window.clearTimeout( self.resizeTimer ); self.resizeTimer = window.setTimeout( function () { self.resize(); }, 180 ); } );
			this.resizeObserver.observe( this.viewport );
		}
	};

	Viewer.prototype.load = async function () {
		var self = this;
		this.status.textContent = text( 'loading', 'Loading PDF…' );
		try {
			var base = l10n.pdfjsBaseUrl;
			this.pdfjs = await import( base + 'pdf.min.mjs' );
			this.pdfjs.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
			var task = this.pdfjs.getDocument( {
				url: this.url,
				cMapUrl: base + 'cmaps/',
				standardFontDataUrl: base + 'standard_fonts/',
				iccUrl: base + 'iccs/',
				wasmUrl: base + 'wasm/'
			} );
			task.onPassword = function ( updatePassword ) {
				var password = window.prompt( text( 'passwordPrompt', 'Enter the password for this PDF:' ) );
				if ( password !== null ) { updatePassword( password ); } else { self.showError( text( 'passwordError', 'A password is required to open this PDF.' ) ); }
			};
			this.pdf = await task.promise;
			this.pageNumber = Math.min( this.pageNumber, this.pdf.numPages );
			this.pageInput.max = String( this.pdf.numPages );
			this.pageCount.textContent = text( 'of', 'of' ) + ' ' + this.pdf.numPages;
			await this.createPageViews();
			this.ready = true;
			this.status.hidden = true;
			this.readText.hidden = false;
			this.toolbar.hidden = ! this.showToolbar;
			this.viewport.hidden = false;
			this.viewport.tabIndex = 0;
			this.sizePages();
			this.setupPageObserver();
			this.goTo( this.pageNumber, true );
			this.updateMobilePrompt();
			this.updateControls();
			this.track( 'view' );
		} catch ( error ) {
			this.showError( text( 'loadError', 'The PDF could not be loaded.' ) );
		}
	};

	Viewer.prototype.createPageViews = async function () {
		// Reserve space with the requested page's dimensions until each page enters the render window.
		var first = await this.pdf.getPage( this.pageNumber );
		this.defaultViewport = first.getViewport( { scale: 1 } );
		for ( var number = 1; number <= this.pdf.numPages; number++ ) {
			var element = document.createElement( 'div' );
			element.className = 'wp-pdf-embed__page';
			element.tabIndex = -1;
			element.setAttribute( 'role', 'group' );
			element.setAttribute( 'aria-label', this.pageLabel( number ) );
			element.setAttribute( 'data-page-number', String( number ) );
			var canvas = document.createElement( 'canvas' );
			canvas.className = 'wp-pdf-embed__canvas';
			canvas.width = canvas.height = 0;
			canvas.setAttribute( 'aria-hidden', 'true' );
			var highlights = document.createElement( 'div' );
			highlights.className = 'wp-pdf-embed__highlights';
			highlights.setAttribute( 'aria-hidden', 'true' );
			var annotations = document.createElement( 'div' );
			annotations.className = 'wp-pdf-embed__annotations';
			[ canvas, highlights, annotations ].forEach( function ( control ) { element.appendChild( control ); } );
			this.pages.appendChild( element );
			this.pageViews.push( { number: number, element: element, canvas: canvas, highlights: highlights, annotations: annotations, page: null, baseViewport: null, viewport: null, renderTask: null, renderedScale: 0, textContent: null } );
		}
		var initial = this.pageViews[ this.pageNumber - 1 ];
		initial.page = first;
		initial.baseViewport = this.defaultViewport;
	};

	Viewer.prototype.loadPage = async function ( view ) {
		if ( view.page ) { return view.page; }
		if ( ! view.loading ) {
			view.loading = this.pdf.getPage( view.number ).then( function ( page ) {
				view.page = page;
				view.baseViewport = page.getViewport( { scale: 1 } );
				return page;
			} ).finally( function () { view.loading = null; } );
		}
		return view.loading;
	};

	Viewer.prototype.sizePages = function () {
		this.availableWidth = Math.max( 100, this.viewport.clientWidth - 32 );
		this.pageViews.forEach( view => this.sizePage( view ) );
	};

	Viewer.prototype.sizePage = function ( view ) {
		var base = view.baseViewport || this.defaultViewport;
		var scale = ( this.availableWidth / base.width ) * this.scaleMultiplier;
		view.viewport = base.clone( { scale: scale } );
		view.element.style.width = Math.floor( view.viewport.width ) + 'px';
		view.element.style.height = Math.floor( view.viewport.height ) + 'px';
	};

	Viewer.prototype.setupPageObserver = function () {
		var self = this;
		if ( ! this.continuous || ! window.IntersectionObserver ) { return; }
		this.pageObserver = new IntersectionObserver( function ( entries ) {
			entries.forEach( function ( entry ) {
				var view = self.pageViews[ Number( entry.target.dataset.pageNumber ) - 1 ];
				view.observed = entry.isIntersecting;
				if ( view.observed ) { self.requestPage( view ); } else { self.releasePage( view ); }
			} );
			self.handleScroll();
		}, { root: this.viewport, rootMargin: '700px 0px' } );
		this.pageViews.forEach( function ( view ) { self.pageObserver.observe( view.element ); } );
	};

	Viewer.prototype.releasePage = function ( view ) {
		if ( ! this.nearby.delete( view ) ) { return; }
		this.pending.delete( view );
		if ( view.renderTask ) { view.renderTask.cancel(); }
		view.canvas.width = view.canvas.height = 0;
		view.renderedScale = 0;
		view.highlights.replaceChildren();
	};

	Viewer.prototype.requestPage = function ( view ) {
		this.nearby.add( view );
		if ( view.renderedScale === view.viewport.scale ) { return; }
		this.pending.add( view );
		this.pumpRenders();
	};

	Viewer.prototype.pumpRenders = function () {
		var self = this;
		for ( const view of this.pending ) {
			if ( this.activeRenders >= 3 ) { break; }
			if ( view.busy ) { continue; }
			this.pending.delete( view );
			view.busy = true;
			this.activeRenders++;
			this.renderPage( view ).catch( function ( error ) {
				if ( ! error || error.name !== 'RenderingCancelledException' ) { self.showError( text( 'loadError', 'The PDF could not be loaded.' ) ); }
			} ).finally( function () {
				view.busy = false;
				view.renderTask = null;
				self.activeRenders--;
				self.pumpRenders();
			} );
		}
	};

	Viewer.prototype.renderPage = async function ( view ) {
		await this.loadPage( view );
		if ( ! this.nearby.has( view ) || view.renderedScale === view.viewport.scale ) { return; }
		var oldHeight = view.element.offsetHeight;
		var above = view.element.offsetTop + oldHeight <= this.viewport.scrollTop;
		this.sizePage( view );
		if ( above ) { this.viewport.scrollTop += view.element.offsetHeight - oldHeight; }
		var viewport = view.viewport;
		view.renderedScale = 0;
		var outputScale = Math.min( window.devicePixelRatio || 1, 2 );
		view.canvas.width = Math.floor( view.viewport.width * outputScale );
		view.canvas.height = Math.floor( view.viewport.height * outputScale );
		view.canvas.style.width = Math.floor( view.viewport.width ) + 'px';
		view.canvas.style.height = Math.floor( view.viewport.height ) + 'px';
		var task = view.page.render( { canvas: view.canvas, viewport: viewport, transform: outputScale !== 1 ? [ outputScale, 0, 0, outputScale, 0, 0 ] : null } );
		view.renderTask = task;
		await task.promise;
		if ( ! this.nearby.has( view ) ) { return; }
		view.renderedScale = viewport.scale;
		this.renderAnnotations( view );
		this.drawHighlights( view );
	};

	Viewer.prototype.renderAnnotations = function ( view ) {
		var self = this;
		if ( ! view.annotationLinks ) {
			view.annotationLinks = view.page.getAnnotations( { intent: 'display' } ).then( function ( annotations ) {
				return annotations.flatMap( function ( annotation ) {
					if ( ! annotation.rect || ( ! annotation.url && ! annotation.dest ) ) { return []; }
					var anchor = document.createElement( 'a' );
					anchor.className = 'wp-pdf-embed__annotation-link';
					var label = ( annotation.contentsObj && annotation.contentsObj.str ) || annotation.title || annotation.url || text( 'internalLink', 'Go to another PDF page' );
					if ( annotation.url ) {
						var safeUrl = safeExternalUrl( annotation.url );
						if ( ! safeUrl ) { return []; }
						anchor.href = safeUrl;
						if ( self.container.getAttribute( 'data-new-window' ) === 'true' ) {
							anchor.target = '_blank';
							anchor.rel = 'noopener noreferrer';
							label = text( 'newTabLink', '%s (opens in a new tab)' ).replace( '%s', function () { return label; } );
						}
					} else {
						anchor.href = '#';
						anchor.addEventListener( 'click', function ( event ) { event.preventDefault(); self.goToDestination( annotation.dest ); } );
					}
					anchor.setAttribute( 'aria-label', label );
					view.annotations.appendChild( anchor );
					return [ { anchor: anchor, rect: annotation.rect } ];
				} );
			} );
		}
		view.annotationLinks.then( function ( links ) {
			links.forEach( function ( link ) {
				var rectangle = view.viewport.convertToViewportRectangle( link.rect );
				link.anchor.style.left = Math.min( rectangle[ 0 ], rectangle[ 2 ] ) + 'px';
				link.anchor.style.top = Math.min( rectangle[ 1 ], rectangle[ 3 ] ) + 'px';
				link.anchor.style.width = Math.abs( rectangle[ 0 ] - rectangle[ 2 ] ) + 'px';
				link.anchor.style.height = Math.abs( rectangle[ 1 ] - rectangle[ 3 ] ) + 'px';
			} );
		} ).catch( function () {
			self.showError( text( 'annotationError', 'Some links could not be loaded. Try opening the original PDF.' ) );
		} );
	};

	Viewer.prototype.goToDestination = function ( destination ) {
		var self = this;
		var destinationPromise = typeof destination === 'string' ? this.pdf.getDestination( destination ) : Promise.resolve( destination );
		destinationPromise.then( function ( explicitDestination ) {
			if ( ! explicitDestination || explicitDestination[ 0 ] === undefined ) { return; }
			var reference = explicitDestination[ 0 ];
			return typeof reference === 'number' ? reference : self.pdf.getPageIndex( reference );
		} ).then( function ( index ) {
			if ( self.goTo( index + 1, true ) ) {
				self.pageViews[ index ].element.focus( { preventScroll: true } );
			}
		} ).catch( function () {
			self.liveStatus.textContent = text( 'destinationError', 'The linked PDF page could not be opened.' );
		} );
	};

	Viewer.prototype.showSinglePage = function ( pageNumber ) {
		if ( this.singlePage ) {
			this.singlePage.hidden = true;
		} else {
			this.pageViews.forEach( view => { view.element.hidden = true; } );
		}
		this.singlePage = this.pageViews[ pageNumber - 1 ].element;
		this.singlePage.hidden = false;
	};

	Viewer.prototype.goTo = function ( pageNumber, immediate ) {
		if ( ! this.isValidPage( pageNumber ) ) { return false; }
		this.pageNumber = pageNumber;
		this.pageInput.value = String( pageNumber );
		this.pageInput.removeAttribute( 'aria-invalid' );
		this.pageInput.setAttribute( 'aria-describedby', this.pageCount.id );
		this.pageError.textContent = '';
		this.updateControls();
		var view = this.pageViews[ pageNumber - 1 ];
		if ( ! this.continuous ) { this.showSinglePage( pageNumber ); }
		// A second jump can interrupt smooth scrolling before the first target enters the observer.
		if ( this.jumpTarget && this.jumpTarget !== view && ! this.jumpTarget.observed ) {
			this.releasePage( this.jumpTarget );
		}
		this.jumpTarget = view;
		this.requestPage( view );
		var reduceMotion = window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
		this.viewport.scrollTo( { top: view.element.offsetTop - this.pages.offsetTop, behavior: immediate || reduceMotion ? 'instant' : 'smooth' } );
		if ( this.continuous && ! this.pageObserver ) { this.renderVisiblePages(); }
		return true;
	};

	Viewer.prototype.pageLabel = function ( number ) {
		return text( 'pagePosition', 'Page %1$s of %2$s' ).replace( '%1$s', number ).replace( '%2$s', this.pdf.numPages );
	};

	Viewer.prototype.changePage = function ( number ) {
		if ( this.goTo( number ) ) { this.liveStatus.textContent = this.pageLabel( number ); }
	};

	Viewer.prototype.isValidPage = function ( number ) {
		return this.ready && Number.isInteger( number ) && number >= 1 && number <= this.pdf.numPages;
	};

	Viewer.prototype.submitPageNumber = function () {
		var number = this.pageInput.valueAsNumber;
		if ( this.isValidPage( number ) ) {
			this.changePage( number );
			return;
		}
		this.pageInput.setAttribute( 'aria-invalid', 'true' );
		this.pageInput.setAttribute( 'aria-describedby', this.pageCount.id + ' ' + this.pageError.id );
		this.pageError.textContent = text( 'pageError', 'Enter a page number from 1 to %s.' ).replace( '%s', this.pdf.numPages );
	};

	Viewer.prototype.handleScroll = function () {
		var self = this;
		if ( ! this.continuous || ! this.textPanel.hidden || this.scrollFrame ) { return; }
		this.scrollFrame = window.requestAnimationFrame( function () {
			self.scrollFrame = null;
			var viewportTop = self.viewport.getBoundingClientRect().top;
			var closest = self.pageNumber;
			var distance = Infinity;
			if ( ! self.pageObserver ) { self.renderVisiblePages(); }
			self.nearby.forEach( function ( view ) {
				var currentDistance = Math.abs( view.element.getBoundingClientRect().top - viewportTop - 8 );
				if ( currentDistance < distance ) { distance = currentDistance; closest = view.number; }
			} );
			if ( closest !== self.pageNumber ) {
				self.pageNumber = closest;
				if ( ! self.pageInput.hasAttribute( 'aria-invalid' ) && document.activeElement !== self.pageInput ) {
					self.pageInput.value = String( closest );
				}
				self.updateControls();
			}
		} );
	};

	Viewer.prototype.renderVisiblePages = function () {
		var viewportRect = this.viewport.getBoundingClientRect();
		var self = this;
		this.pageViews.forEach( function ( view ) {
			var rect = view.element.getBoundingClientRect();
			if ( rect.bottom > viewportRect.top - 700 && rect.top < viewportRect.bottom + 700 ) {
				self.requestPage( view );
			} else {
				self.releasePage( view );
			}
		} );
	};

	Viewer.prototype.zoom = function ( delta ) {
		var multiplier = Math.max( 0.4, Math.min( 3, Math.round( ( this.scaleMultiplier + delta ) * 100 ) / 100 ) );
		if ( multiplier === this.scaleMultiplier ) { return; }
		this.scaleMultiplier = multiplier;
		this.zoomOutButton.setAttribute( 'aria-disabled', String( multiplier <= 0.4 ) );
		this.zoomInButton.setAttribute( 'aria-disabled', String( multiplier >= 3 ) );
		this.liveStatus.textContent = text( 'zoomLevel', 'Zoom %s%%' ).replace( '%s', Math.round( multiplier * 100 ) ).replace( '%%', '%' );
		this.resize();
	};

	Viewer.prototype.resize = function () {
		var self = this;
		if ( ! this.ready ) { return; }
		if ( this.textPanel.hidden ) {
			this.sizePages();
			this.nearby.forEach( function ( view ) { self.requestPage( view ); } );
			if ( this.continuous && ! this.pageObserver ) { this.renderVisiblePages(); }
		}
		this.updateMobilePrompt();
	};

	Viewer.prototype.toggleSearch = function () {
		this.searchBar.hidden = ! this.searchBar.hidden;
		this.searchButton.setAttribute( 'aria-expanded', String( ! this.searchBar.hidden ) );
		( this.searchBar.hidden ? this.searchButton : this.searchInput ).focus();
	};

	Viewer.prototype.getPageText = function ( view ) {
		if ( ! view.textPromise ) {
			view.textPromise = this.loadPage( view ).then( page => page.getTextContent() ).then( function ( content ) {
				view.textContent = content;
				return content;
			} ).catch( function ( error ) {
				view.textPromise = null;
				throw error;
			} );
		}
		return view.textPromise;
	};

	Viewer.prototype.toggleText = function () {
		var reading = this.textPanel.hidden;
		if ( reading ) { this.documentScroll = [ this.viewport.scrollLeft, this.viewport.scrollTop ]; }
		this.textPanel.hidden = ! reading;
		this.pages.hidden = reading;
		this.toolbar.hidden = reading || ! this.showToolbar;
		this.searchBar.hidden = reading || this.searchButton.getAttribute( 'aria-expanded' ) !== 'true';
		this.readText.setAttribute( 'aria-expanded', String( reading ) );
		this.viewport.setAttribute( 'aria-label', reading ? text( 'pdfText', 'PDF text' ) : text( 'pdfPages', 'PDF pages' ) );
		this.viewport.scrollTo( reading ? 0 : this.documentScroll[ 0 ], reading ? 0 : this.documentScroll[ 1 ] );
		this.resize();
		if ( reading ) { this.loadText(); }
	};

	Viewer.prototype.loadText = async function () {
		if ( this.textLoaded || this.textLoading ) { return; }
		this.textLoading = true;
		var loading = text( 'loadingText', 'Loading document text…' );
		this.liveStatus.textContent = loading;
		this.textPanel.textContent = loading;
		try {
			var fragments = document.createDocumentFragment();
			var help = document.createElement( 'p' );
			help.textContent = text( 'textHelp', 'Text extracted from the PDF. For images, links, and document structure, use the accessible version if provided or open the original PDF.' );
			fragments.appendChild( help );
			for ( var view of this.pageViews ) {
				var content = await this.getPageText( view );
				var section = document.createElement( 'div' );
				section.className = 'wp-pdf-embed__text-page';
				section.setAttribute( 'role', 'group' );
				section.setAttribute( 'aria-label', this.pageLabel( view.number ) );
				var label = document.createElement( 'div' );
				label.className = 'wp-pdf-embed__text-page-label';
				label.setAttribute( 'aria-hidden', 'true' );
				label.textContent = this.pageLabel( view.number );
				var paragraph = document.createElement( 'p' );
				paragraph.dir = 'auto';
				paragraph.textContent = content.items.map( function ( item ) {
					return ( item.str || '' ) + ( item.hasEOL ? '\n' : '' );
				} ).join( '' ).trim() || text( 'noText', 'No extractable text was found on this page.' );
				section.append( label, paragraph );
				fragments.appendChild( section );
			}
			this.textPanel.replaceChildren( fragments );
			this.textLoaded = true;
			if ( ! this.textPanel.hidden ) { this.liveStatus.textContent = text( 'textReady', 'Document text is ready.' ); }
		} catch ( error ) {
			this.textPanel.textContent = text( 'textError', 'The document text could not be loaded. Try opening the original PDF.' );
			if ( ! this.textPanel.hidden ) { this.liveStatus.textContent = this.textPanel.textContent; }
		} finally {
			this.textLoading = false;
		}
	};

	// PDF.js can split a word at a font change. Search the page once, then
	// map each match back to the text items that supply its coordinates.
	function collectPageMatches( view, pattern, matches ) {
		var pageText = '';
		var runs = [];
		view.textContent.items.forEach( function ( item, itemIndex ) {
			if ( item.str ) {
				var start = pageText.length;
				pageText += item.str;
				// PDF.js may supply the space between words as its own item.
				if ( item.str.trim() ) {
					runs.push( { itemIndex: itemIndex, start: start, end: pageText.length } );
				}
			}
			if ( item.hasEOL ) { pageText += '\n'; }
		} );
		var first = 0;
		for ( const hit of pageText.matchAll( pattern ) ) {
			var end = hit.index + hit[ 0 ].length;
			var fragments = [];
			while ( first < runs.length && runs[ first ].end <= hit.index ) { first++; }
			for ( var i = first; i < runs.length && runs[ i ].start < end; i++ ) {
				var run = runs[ i ];
				var start = Math.max( run.start, hit.index );
				fragments.push( { itemIndex: run.itemIndex, offset: start - run.start, length: Math.min( run.end, end ) - start } );
			}
			matches.push( { page: view.number, fragments: fragments } );
		}
	}

	Viewer.prototype.performSearch = async function () {
		var query = this.searchInput.value.trim();
		var request = this.searchRequest = ( this.searchRequest || 0 ) + 1;
		this.searchMatches = [];
		this.searchIndex = -1;
		this.pageViews.forEach( function ( view ) { view.matches = []; } );
		this.nearby.forEach( function ( view ) { view.highlights.replaceChildren(); } );
		if ( ! query || ! this.ready ) { this.searchStatus.textContent = ''; return; }
		this.searchStatus.textContent = text( 'loadingText', 'Loading document text…' );
		try {
			var matches = [];
			// Match literal text and allow a phrase to wrap onto another line.
			var pattern = new RegExp( query.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ).replace( /\s+/g, '\\s+' ), 'giu' );
			for ( var view of this.pageViews ) {
				await this.getPageText( view );
				if ( request !== this.searchRequest || query !== this.searchInput.value.trim() ) { return; }
				collectPageMatches( view, pattern, matches );
			}
			this.searchMatches = matches;
			if ( ! matches.length ) { this.searchStatus.textContent = text( 'noMatches', 'No matches found' ); return; }
			matches.forEach( match => {
				match.indexInPage = this.pageViews[ match.page - 1 ].matches.push( match ) - 1;
			} );
			this.nearby.forEach( page => this.drawHighlights( page ) );
			this.findNext( 1 );
		} catch ( error ) {
			if ( request === this.searchRequest ) { this.searchStatus.textContent = text( 'searchError', 'The document text could not be searched.' ); }
		}
	};

	Viewer.prototype.findNext = function ( direction ) {
		if ( ! this.searchMatches.length ) { this.performSearch(); return; }
		var previous = this.searchMatches[ this.searchIndex ];
		this.searchIndex = ( this.searchIndex + direction + this.searchMatches.length ) % this.searchMatches.length;
		var match = this.searchMatches[ this.searchIndex ];
		this.searchStatus.textContent = text( 'searchPosition', 'Match %1$s of %2$s on page %3$s' )
			.replace( '%1$s', this.searchIndex + 1 ).replace( '%2$s', this.searchMatches.length ).replace( '%3$s', match.page );
		if ( previous ) {
			this.pageViews[ previous.page - 1 ].highlights.querySelectorAll( '.is-current' ).forEach( node => node.classList.remove( 'is-current' ) );
		}
		var view = this.pageViews[ match.page - 1 ];
		this.sizePage( view );
		this.goTo( match.page, true );
		if ( ! view.highlights.childElementCount ) { this.drawHighlights( view ); }
		var current = view.highlights.querySelectorAll( '[data-match="' + match.indexInPage + '"]' );
		current.forEach( node => node.classList.add( 'is-current' ) );
		if ( current.length ) {
			this.viewport.scrollTop = view.element.offsetTop + current[ 0 ].offsetTop - ( this.viewport.clientHeight / 2 );
		}
	};

	Viewer.prototype.drawHighlights = function ( view ) {
		var self = this;
		view.highlights.replaceChildren();
		if ( ! view.matches || ! view.matches.length ) { return; }
		view.matches.forEach( function ( match ) {
			match.fragments.forEach( function ( fragment ) {
				var item = view.textContent.items[ fragment.itemIndex ];
				var transform = self.pdfjs.Util.transform( view.viewport.transform, item.transform );
				var height = Math.max( 4, Math.hypot( transform[ 2 ], transform[ 3 ] ) );
				var unit = Math.max( 4, item.width * view.viewport.scale ) / item.str.length;
				var highlight = document.createElement( 'span' );
				highlight.dataset.match = match.indexInPage;
				highlight.className = 'wp-pdf-embed__highlight' + ( match === self.searchMatches[ self.searchIndex ] ? ' is-current' : '' );
				highlight.style.left = ( transform[ 4 ] + unit * fragment.offset ) + 'px';
				highlight.style.top = ( transform[ 5 ] - height ) + 'px';
				highlight.style.width = Math.max( 3, unit * fragment.length ) + 'px';
				highlight.style.height = height + 'px';
				view.highlights.appendChild( highlight );
			} );
		} );
	};

	Viewer.prototype.toggleFullscreen = async function ( trigger ) {
		try {
			if ( document.fullscreenElement === this.container ) {
				await document.exitFullscreen();
			} else if ( this.container.requestFullscreen && document.fullscreenEnabled ) {
				this.fullscreenTrigger = trigger;
				await this.container.requestFullscreen();
			} else {
				window.open( this.url, '_blank', 'noopener' );
			}
		} catch ( error ) {
			this.showError( text( 'fullscreenError', 'Full screen is unavailable. Try opening the original PDF.' ) );
		}
	};

	Viewer.prototype.fullscreenChanged = function () {
		var active = document.fullscreenElement === this.container;
		if ( active === this.container.classList.contains( 'is-fullscreen' ) ) { return; }
		var label = active ? text( 'exitFullscreen', 'Exit full screen' ) : text( 'fullscreen', 'Full screen' );
		this.fullscreenButton.setAttribute( 'aria-label', label );
		this.fullscreenButton.setAttribute( 'title', label );
		this.container.classList.toggle( 'is-fullscreen', active );
		this.resize();
		if ( active ) {
			this.fullscreenButton.focus();
		} else if ( this.fullscreenTrigger && ! this.fullscreenTrigger.hidden ) {
			this.fullscreenTrigger.focus();
		} else {
			this.readText.focus();
		}
	};

	Viewer.prototype.updateMobilePrompt = function () {
		var threshold = parseInt( this.container.getAttribute( 'data-mobile-width' ), 10 ) || 0;
		var fullscreen = document.fullscreenElement === this.container;
		var showPrompt = this.textPanel.hidden && ! fullscreen && threshold > this.container.clientWidth;
		var focused = document.activeElement;
		this.mobilePrompt.hidden = ! showPrompt;
		this.fullscreenButton.hidden = ! fullscreen && ( ! this.showToolbar || showPrompt );
		if ( focused === this.mobilePrompt && this.mobilePrompt.hidden ) {
			( this.fullscreenButton.hidden ? this.readText : this.fullscreenButton ).focus();
		} else if ( focused === this.fullscreenButton && this.fullscreenButton.hidden ) {
			( showPrompt ? this.mobilePrompt : this.readText ).focus();
		}
	};

	Viewer.prototype.track = function ( eventName ) {
		var id = parseInt( this.container.getAttribute( 'data-attachment-id' ), 10 );
		var token = this.container.getAttribute( 'data-track-' + eventName );
		if ( ! token || ! id || ! text( 'ajaxUrl', '' ) ) { return; }
		var data = new FormData();
		data.append( 'action', 'wp_pdf_embed_track' );
		data.append( 'attachment_id', String( id ) );
		data.append( 'event', eventName );
		data.append( 'token', token );
		window.fetch( text( 'ajaxUrl', '' ), { method: 'POST', body: data, credentials: 'same-origin', keepalive: true } ).catch( function () {} );
	};

	Viewer.prototype.updateControls = function () {
		this.previousButton.setAttribute( 'aria-disabled', String( this.pageNumber <= 1 ) );
		this.nextButton.setAttribute( 'aria-disabled', String( this.pageNumber >= this.pdf.numPages ) );
	};
	Viewer.prototype.showError = function ( message ) { this.status.hidden = false; this.status.classList.add( 'wp-pdf-embed__status--error' ); this.status.textContent = message; };

	function initialize() {
		var viewers = document.querySelectorAll( '.wp-pdf-embed:not([data-initialized])' );
		for ( var index = 0; index < viewers.length; index++ ) { viewers[ index ].setAttribute( 'data-initialized', 'true' ); new Viewer( viewers[ index ] ); }
	}

	if ( document.readyState === 'loading' ) { document.addEventListener( 'DOMContentLoaded', initialize ); } else { initialize(); }
} )();
